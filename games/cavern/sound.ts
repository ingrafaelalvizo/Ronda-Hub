// Everything you hear. There is no music: only water, rock, your own body, and the size of the dark around them.
// sound.worker.ts renders the samples once. Each one is then placed in the room, dulled by rock in the way, and sent
// through two echoes (a tight crawl and a vast hall) mixed by the walls really found around the listener.
import * as T from 'three'
import type { World } from '../common/stage'
import { clamp } from '../common/net'
import { deck, noise, type Cave, type Link, type Room } from './cave'
import type { Biome } from './data'
import type { View } from './sim'
import { bank, type Sample } from './synth'
import type { Made } from './sound.worker'
import type { Body } from './walk'

type At = { x: number; y?: number; z: number }
type Opt = { gain?: number; rate?: number; range?: number; delay?: number; wet?: number; dull?: number }
type Here = {
  v: View
  body: Body
  focus: T.Vector3
  under: boolean
  lit: boolean
  biome: Biome
  room?: Room
  link?: Link
  shaking: number
  choke: number
  weak: number
  dead: boolean
}
type Voice = {
  at?: T.Vector3
  wet: number
  range: number
  level: number
  dull: number
  gain: GainNode
  send: GainNode
  low: BiquadFilterNode
  pan?: PannerNode
  src: AudioBufferSourceNode
  name: Sample
  end: number
}
type Bed = { gain: GainNode; low: BiquadFilterNode; pan?: PannerNode; src: AudioBufferSourceNode }

// How loud each sound is against the others, its reach in metres, and how much its pitch wanders.
const mixing: Record<Sample, [gain: number, range: number, vary: number]> = {
  trickle: [0.3, 12, 0],
  stream: [0.6, 24, 0],
  fall: [0.95, 46, 0],
  under: [0.55, 0, 0],
  air: [0.07, 0, 0],
  buzz: [0.1, 0, 0],
  drip: [0.34, 30, 0.12],
  plip: [0.24, 20, 0.12],
  wade: [0.7, 32, 0.1],
  puddle: [0.55, 26, 0.1],
  stroke: [0.6, 26, 0.1],
  splash: [1.1, 60, 0.06],
  rock: [0.5, 28, 0.08],
  gravel: [0.5, 30, 0.08],
  mud: [0.55, 24, 0.1],
  wood: [0.6, 34, 0.08],
  ice: [0.5, 32, 0.08],
  climb: [0.4, 18, 0.1],
  rung: [0.5, 26, 0.06],
  crawl: [0.45, 20, 0.1],
  inhale: [0.5, 6, 0.06],
  exhale: [0.5, 6, 0.06],
  mask: [0.5, 8, 0.04],
  heart: [1, 0, 0.02],
  gasp: [0.9, 24, 0.05],
  hurt: [0.9, 50, 0.07],
  shout: [1.2, 130, 0.03],
  answer: [0.9, 130, 0.05],
  thump: [0.9, 36, 0.1],
  zip: [0.34, 10, 0.06],
  clip: [0.42, 18, 0.05],
  tap: [0.5, 24, 0.06],
  tug: [0.6, 20, 0.06],
  ignite: [0.75, 30, 0.05],
  crack: [0.55, 18, 0.05],
  click: [0.3, 14, 0.06],
  stutter: [0.3, 10, 0.15],
  shutter: [0.5, 20, 0.02],
  brush: [0.34, 12, 0.08],
  rustle: [0.3, 10, 0.08],
  chalk: [0.34, 16, 0.08],
  fuse: [0.5, 26, 0.03],
  pick: [0.9, 60, 0.06],
  clink: [0.6, 44, 0.06],
  gem: [0.5, 50, 0.05],
  rocks: [0.9, 60, 0.12],
  pebble: [0.5, 32, 0.12],
  rumble: [1, 0, 0.03],
  quake: [1.25, 0, 0.03],
  collapse: [1.5, 160, 0.02],
  blast: [1.7, 240, 0.04],
  bones: [0.6, 34, 0.1],
  creak: [0.6, 42, 0.14],
  snap: [1, 90, 0.08],
  skitter: [0.5, 32, 0.14],
  hiss: [0.8, 52, 0.1],
  squeal: [0.9, 70, 0.12],
  bats: [0.9, 80, 0.05],
  howl: [0.55, 90, 0.08],
  groan: [0.9, 110, 0.06],
  tumble: [0.6, 90, 0.08],
  murmur: [0.5, 80, 0.05],
  beast: [0.9, 70, 0.05],
  chitter: [0.34, 40, 0.08],
  knock: [0.85, 80, 0.05],
  moan: [0.7, 110, 0.06],
  song: [0.6, 120, 0.1],
  split: [0.8, 90, 0.1],
}
type Omen = { n: Sample; from: number; odds: number; near: number; far: number; biome?: Biome; held?: number }
// What the dark does. `held` is how long the cave falls silent first.
const omens: Omen[] = [
  { n: 'howl', from: 0, odds: 3, near: 16, far: 30 },
  { n: 'tumble', from: 8, odds: 3, near: 14, far: 34 },
  { n: 'groan', from: 20, odds: 2.4, near: 12, far: 30 },
  { n: 'pebble', from: 12, odds: 1.6, near: 6, far: 14 },
  { n: 'skitter', from: 30, odds: 1.2, near: 8, far: 16 },
  { n: 'knock', from: 45, odds: 1.6, near: 12, far: 24, held: 3 },
  { n: 'chitter', from: 40, odds: 1.6, near: 8, far: 15, held: 2 },
  { n: 'murmur', from: 60, odds: 1.8, near: 18, far: 30, held: 4 },
  { n: 'beast', from: 90, odds: 1.8, near: 14, far: 24, held: 5 },
  { n: 'moan', from: 0, odds: 4.5, near: 12, far: 34, biome: 'mine' },
  { n: 'creak', from: 0, odds: 2, near: 6, far: 16, biome: 'mine' },
  { n: 'song', from: 0, odds: 5, near: 16, far: 40, biome: 'ice' },
  { n: 'split', from: 0, odds: 2, near: 5, far: 20, biome: 'ice' },
]
const any = (a: number, b: number) => a + Math.random() * (b - a)
// Evenly spread directions, used to feel out the walls.
const rays = Array.from({ length: 18 }, (_, i) => {
  const y = 1 - ((i + 0.5) / 18) * 2,
    r = Math.sqrt(1 - y * y),
    a = i * 2.399963
  return [Math.cos(a) * r, y, Math.sin(a) * r, 4] as [number, number, number, number]
})

export class Ears {
  // 0 in a crawl, 1 in a great hall
  open = 0.3
  private worker?: Worker
  private made: Made[] = []
  private takes = new Map<Sample, AudioBuffer[]>()
  private last = new Map<Sample, number>()
  private voices: Voice[] = []
  private beds = new Map<string, Bed>()
  private g?: {
    dry: GainNode
    wet: GainNode
    muffle: BiquadFilterNode
    gate: GainNode
    tight: ConvolverNode
    hall: ConvolverNode
    small: GainNode
    big: GainNode
  }
  private probe = 0
  private probeIn = 0
  private sites: {
    x: number
    y: number
    z: number
    pool: boolean
    every: number
    next: number
    rate: number
  }[] = []
  private siteIn = 0
  private sourceIn = 0
  private sources: { fall?: T.Vector3; stream?: T.Vector3; trickle?: T.Vector3 } = {}
  private omenIn = any(45, 80)
  private past: Sample[] = []
  private held = 0
  private next?: Omen
  private breath = 1
  private heart = 0
  private walked = 0
  private still = 0
  private stepped: Sample = 'rock'
  private shadow = any(60, 140)
  private deaf = 0
  private power = 1
  private spark = 0
  private wasUnder = false
  private wasIn = 0
  private stroke = 0
  private answered = 0
  private depth = 0
  private busy = 0
  constructor(
    private w: World,
    private cave: Cave,
  ) {
    this.worker = new Worker(new URL('./sound.worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = (e: MessageEvent<Made>) => this.made.push(e.data)
  }

  // ------------------------------------------------------------ for the rest of the game
  play(name: Sample, at?: At, o: Opt = {}) {
    const c = this.w.audio.ctx,
      g = this.g
    if (!c || !g || c.state !== 'running' || this.w.props.paused) return
    const take = this.pick(name)
    if (!take || this.voices.length > 40) return
    const [base, reach, vary] = mixing[name],
      range = o.range ?? (reach || 30),
      p = at && new T.Vector3(at.x, at.y ?? this.w.camera.position.y, at.z),
      d = p ? p.distanceTo(this.w.camera.position) : 0
    if (d > range) return
    const src = c.createBufferSource(),
      gain = c.createGain(),
      low = c.createBiquadFilter(),
      send = c.createGain(),
      rate = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * vary),
      when = c.currentTime + (o.delay ?? 0)
    src.buffer = take
    src.playbackRate.value = rate
    low.type = 'lowpass'
    low.Q.value = 0.4
    src.connect(low).connect(gain)
    const v: Voice = {
      at: p,
      wet: o.wet ?? 1,
      range,
      level: base * (o.gain ?? 1),
      dull: Math.min(o.dull ?? 20000, p && d > 1.5 && this.blocked(p) ? 950 : 20000),
      gain,
      send,
      low,
      src,
      name,
      end: when + take.duration / rate,
    }
    if (p && d > 0.8) {
      const pan = (v.pan = c.createPanner())
      pan.panningModel =
        this.voices.filter((o) => o.pan?.panningModel === 'HRTF').length < 12 ? 'HRTF' : 'equalpower'
      pan.rolloffFactor = 0
      gain.connect(pan).connect(g.dry)
    } else gain.connect(g.dry)
    low.connect(send).connect(g.wet)
    send.gain.value = gain.gain.value = 0
    this.place(v, true)
    src.start(when)
    src.onended = () => {
      gain.disconnect()
      send.disconnect()
      v.pan?.disconnect()
      this.voices = this.voices.filter((o) => o !== v)
    }
    this.voices.push(v)
    return v
  }
  // One footfall. The ground decides what it sounds like. Leave `at` out for your own feet.
  step(b: { x: number; y: number; z: number; h: number }, mine: boolean, gain = 1) {
    const { cave } = this,
      deep = (cave.water(b.x, b.y + 0.04, b.z) ?? -1e9) - b.y
    let name: Sample = 'rock'
    if (deep > 0.28) name = 'wade'
    else if (b.h < 0.95) name = 'crawl'
    else if (deep > 0.02) name = 'puddle'
    else if (this.planks(b.x, b.y, b.z)) name = 'wood'
    else {
      const w = cave.where(b.x, b.y + 0.8, b.z),
        biome = w.room?.biome ?? w.link?.biome,
        k = noise(b.x * 0.35, 3, b.z * 0.35)
      name =
        biome === 'ice'
          ? k > -0.35
            ? 'ice'
            : 'rock'
          : biome === 'mine'
            ? k > -0.15
              ? 'gravel'
              : 'rock'
            : k > 0.3
              ? 'gravel'
              : k < -0.34 || (w.link?.stream && k < 0)
                ? 'mud'
                : 'rock'
    }
    if (mine) {
      this.walked++
      this.still = 0
      if (name !== 'crawl') this.stepped = name
    }
    this.play(name, mine ? undefined : b, {
      gain: gain * (mine ? 0.8 : 1.1),
      rate: b.h < 1.2 && name !== 'crawl' ? 0.94 : 1,
    })
    if (name !== 'wade' && name !== 'puddle' && Math.random() < 0.05)
      this.play(
        'pebble',
        { x: b.x + any(-0.6, 0.6), y: b.y, z: b.z + any(-0.6, 0.6) },
        { gain: 0.5, delay: 0.1 },
      )
  }
  // A call, the walls giving it back, and far down, now and then, something else giving it back. Everyone hears the same one.
  shout(at: { x: number; y: number; z: number }, who: string) {
    const rate = 0.88 + (who.charCodeAt(0) % 7) / 24
    this.play('shout', at, { rate })
    if (this.open > 0.16)
      rays
        .filter((r) => r[3] > 5)
        .sort((a, b) => b[3] - a[3])
        .slice(0, 3)
        .forEach((r, i) =>
          this.play('shout', this.along(r, 14 + i * 6), {
            rate: rate * (1 - i * 0.006),
            delay: (0.34 + i * 0.42) * (0.6 + this.open * 0.7),
            gain: [0.4, 0.24, 0.13][i],
            dull: [1900, 1200, 800][i],
            range: 150,
          }),
        )
    const depth = -at.y,
      luck = Math.abs(Math.sin(at.x * 12.9 + at.y * 78.2 + at.z * 37.7) * 43758.5) % 1,
      now = performance.now()
    if (depth < 80 || luck > 0.16 + depth / 2400 || now < this.answered) return
    this.answered = now + 70_000
    const a = luck * 977,
      far = 24 + ((luck * 313) % 14)
    this.held = 9
    this.play(
      'answer',
      { x: at.x + Math.cos(a) * far, y: at.y - 6, z: at.z + Math.sin(a) * far },
      { rate: rate * 0.97, delay: 4.2 + ((luck * 91) % 4.5), gain: 0.75, dull: 1500, range: 150 },
    )
  }
  // The lamp's supply, 1 when it is steady. Call it every frame.
  buzz(power: number) {
    const jump = Math.abs(power - this.power)
    this.power = power
    const now = performance.now()
    if (jump > 0.3 && now > this.spark) {
      this.spark = now + 80
      this.play('stutter', undefined, { gain: 0.4 + jump * 0.6 })
    }
    this.bed('buzz', 'buzz', power > 0.97 ? 0 : 0.35 + (1 - power) * 0.9)
  }
  blast(at: { x: number; y: number; z: number }) {
    this.play('blast', at)
    const d = this.w.camera.position.distanceTo(new T.Vector3(at.x, at.y, at.z))
    if (d < 16) this.deaf = Math.max(this.deaf, 1.3 - d / 16)
  }

  // ------------------------------------------------------------ plumbing
  private pick(name: Sample) {
    const list = this.takes.get(name)?.filter(Boolean)
    if (!list?.length) return
    let i = Math.floor(Math.random() * list.length)
    if (list.length > 1 && i === this.last.get(name)) i = (i + 1) % list.length
    this.last.set(name, i)
    return list[i]
  }
  private blocked(p: T.Vector3) {
    const c = this.w.camera.position,
      d = p.distanceTo(c)
    return this.cave.ray(c.x, c.y, c.z, (p.x - c.x) / d, (p.y - c.y) / d, (p.z - c.z) / d, d - 0.7) < d - 0.7
  }
  private along(r: [number, number, number, number], far: number) {
    const c = this.w.camera.position
    return { x: c.x + r[0] * far, y: c.y + r[1] * far, z: c.z + r[2] * far }
  }
  private planks(x: number, y: number, z: number) {
    for (const s of this.cave.strata.slice(Math.max(0, this.cave.stratumAt(y) - 1)).slice(0, 3))
      for (const b of s.bridges) {
        const dx = b.b[0] - b.a[0],
          dz = b.b[2] - b.a[2],
          t = ((x - b.a[0]) * dx + (z - b.a[2]) * dz) / (dx * dx + dz * dz)
        if (
          t > 0 &&
          t < 1 &&
          Math.abs(deck(b, t) - y) < 0.4 &&
          Math.hypot(b.a[0] + dx * t - x, b.a[2] + dz * t - z) < 1.1
        )
          return true
      }
  }
  // Distance thins the direct sound quickly and the echo slowly, so far things arrive as little but echo.
  private place(v: Voice, first = false) {
    const c = this.w.audio.ctx!,
      t = c.currentTime
    let near = 1,
      d = 0
    if (v.at) {
      const p = rel.copy(v.at).applyMatrix4(this.w.camera.matrixWorldInverse)
      d = p.length()
      near = clamp(1 - d / v.range, 0, 1)
      if (v.pan) {
        v.pan.positionX.value = p.x
        v.pan.positionY.value = p.y
        v.pan.positionZ.value = p.z
      }
    }
    if (!first && !v.at) return
    const shut = v.dull < 2000,
      dry = v.level * near ** 1.7 * (shut ? 0.5 : 1) * (v.at ? 1.25 : 1),
      send = v.level * near ** 0.8 * (v.at ? clamp(0.35 + d / 18, 0.35, 1) : 0.5) * v.wet,
      hz = Math.min(v.dull, 20000 * Math.exp(-d / 34))
    for (const [param, value] of [
      [v.gain.gain, dry],
      [v.send.gain, send],
      [v.low.frequency, Math.max(300, hz)],
    ] as const)
      if (first) param.value = value
      else param.setTargetAtTime(value, t, 0.06)
  }
  // A continuous sound. Gain 0 fades it out, and it starts by itself once its sample is ready.
  private bed(
    id: string,
    name: Sample,
    gain: number,
    o: { at?: T.Vector3; dull?: number; rate?: number; wet?: number; slow?: number } = {},
  ) {
    const c = this.w.audio.ctx,
      g = this.g
    if (!c || !g) return
    let b = this.beds.get(id)
    if (!b) {
      const take = gain > 0 && this.pick(name)
      if (!take) return
      const src = c.createBufferSource(),
        level = c.createGain(),
        low = c.createBiquadFilter(),
        send = c.createGain()
      src.buffer = take
      src.loop = true
      level.gain.value = 0
      low.type = 'lowpass'
      low.Q.value = 0.4
      send.gain.value = o.wet ?? 0.4
      src.connect(low).connect(level)
      b = { gain: level, low, src }
      if (o.at) {
        b.pan = c.createPanner()
        b.pan.panningModel = 'HRTF'
        b.pan.rolloffFactor = 0
        level.connect(b.pan).connect(g.dry)
      } else level.connect(g.dry)
      level.connect(send).connect(g.wet)
      src.start(0, Math.random() * take.duration)
      this.beds.set(id, b)
    }
    const t = c.currentTime
    b.gain.gain.setTargetAtTime(gain * mixing[name][0], t, o.slow ?? 0.12)
    b.low.frequency.setTargetAtTime(o.dull ?? 20000, t, 0.15)
    if (o.rate) b.src.playbackRate.setTargetAtTime(o.rate, t, 0.1)
    if (b.pan && o.at) {
      const p = rel.copy(o.at).applyMatrix4(this.w.camera.matrixWorldInverse)
      b.pan.positionX.setTargetAtTime(p.x, t, 0.05)
      b.pan.positionY.setTargetAtTime(p.y, t, 0.05)
      b.pan.positionZ.setTargetAtTime(p.z, t, 0.05)
    }
  }
  private build(c: AudioContext) {
    const dry = c.createGain(),
      wet = c.createGain(),
      muffle = c.createBiquadFilter(),
      gate = c.createGain(),
      tight = c.createConvolver(),
      hall = c.createConvolver(),
      small = c.createGain(),
      big = c.createGain()
    muffle.type = 'lowpass'
    muffle.frequency.value = 20000
    muffle.Q.value = 0.5
    dry.connect(muffle)
    wet.connect(tight).connect(small).connect(muffle)
    wet.connect(hall).connect(big).connect(muffle)
    // Falling rock bends at the top instead of clipping. The hub's compressor adds about 7 dB after this.
    const top = c.createWaveShaper(),
      half = c.createGain()
    half.gain.value = 0.25
    top.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = (i / 1024 - 1) * 4,
        m = Math.abs(x)
      return m < 0.5 ? x : Math.sign(x) * (0.5 + 0.35 * Math.tanh((m - 0.5) / 0.6))
    })
    muffle.connect(half).connect(top).connect(gate).connect(this.w.audio.bus('sfx')!)
    this.g = { dry, wet, muffle, gate, tight, hall, small, big }
    this.w.audio.space = { dry, wet }
    this.w.audio.hall = 0.5
    this.worker?.postMessage(c.sampleRate)
  }
  // At most two samples per frame are handed to the sound card, so arriving audio never costs a frame.
  private unpack(c: AudioContext) {
    for (let n = 0; n < 2 && this.made.length; n++) {
      const m = this.made.shift()!,
        b = c.createBuffer(m.data.length, m.data[0].length, m.sr)
      m.data.forEach((d, k) => b.copyToChannel(d, k))
      if ('space' in m) this.g![m.space].buffer = b
      else {
        const list = this.takes.get(m.name) ?? []
        list[m.i] = b
        this.takes.set(m.name, list)
      }
    }
  }
  get ready() {
    return (
      [...this.takes.values()].reduce((n, l) => n + l.filter(Boolean).length, 0) /
      Object.values(bank).reduce((n, b) => n + b.n, 0)
    )
  }

  // ------------------------------------------------------------ every frame
  update(h: Here, dt: number, t: number) {
    const c = this.w.audio.ctx
    if (!c) return
    if (!this.g) this.build(c)
    this.unpack(c)
    const g = this.g!,
      now = c.currentTime,
      cam = this.w.camera.position
    this.w.camera.updateMatrixWorld()
    g.gate.gain.setTargetAtTime(this.w.props.paused ? 0 : 1, now, 0.05)
    if (this.w.props.paused) return
    for (const v of this.voices) this.place(v)

    // ---- how big is it here
    if ((this.probeIn -= dt) < 0) {
      this.probeIn = 0.03
      const r = rays[(this.probe = (this.probe + 1) % rays.length)]
      r[3] = Math.min(45, this.cave.ray(cam.x, cam.y, cam.z, r[0], r[1], r[2], 45))
      const mean = Math.exp(rays.reduce((a, r) => a + Math.log(Math.max(0.5, r[3])), 0) / rays.length)
      this.open += (clamp(Math.log(mean / 1.3) / Math.log(11), 0, 1) - this.open) * 0.12
    }
    const { open } = this
    this.deaf = Math.max(0, this.deaf - dt * 0.28)
    g.small.gain.setTargetAtTime((0.5 - open * 0.36) * (h.under ? 0.5 : 1), now, 0.15)
    g.big.gain.setTargetAtTime((0.05 + open ** 1.3 * 0.95) * (h.under ? 0.4 : 1), now, 0.25)
    g.muffle.frequency.setTargetAtTime(
      h.under ? 520 : 20000 * (1 - clamp(this.deaf, 0, 1)) ** 2 + 420,
      now,
      h.under ? 0.04 : 0.1,
    )
    if (h.under !== this.wasUnder) {
      this.wasUnder = h.under
      this.play(h.under ? 'splash' : 'stroke', undefined, { gain: h.under ? 0.45 : 0.9 })
    }

    const depth = (this.depth = Math.max(0, -h.focus.y)),
      others = h.v.a!.filter((o) => o.st === 'up').length,
      alone = others === 0,
      quiet = this.held > 0
    this.held = Math.max(0, this.held - dt)
    const threat = (
      h.v.mobs as unknown as [number, string, number, number, number, number, ...unknown[]][]
    ).reduce((k, m) => {
      const mood = m[12] as string
      if (m[1] === 'cricket' || m[1] === 'olm' || mood === 'dead' || mood === 'lurk') return k
      return Math.max(k, 1 - Math.hypot(m[3] - h.focus.x, m[4] - h.focus.y, m[5] - h.focus.z) / 26)
    }, 0)
    this.busy = Math.max(this.busy - dt, threat > 0.3 || h.shaking > 0 || h.v.swarms!.length ? 12 : 0)

    // ---- beds
    const speed = Math.hypot(h.body.vx, h.body.vy, h.body.vz)
    this.bed(
      'air',
      'air',
      quiet ? 0 : (0.45 + open * 0.9 + (h.biome === 'ice' ? 0.7 : 0)) * (0.8 + Math.sin(t * 0.23) * 0.2),
      { slow: 0.9, rate: h.biome === 'ice' ? 1.5 : 1, wet: 0.2 },
    )
    this.bed('under', 'under', h.under ? 1 : 0, { wet: 0 })
    this.bed('rush', 'air', clamp((speed - 7) / 13, 0, 1) * 9, { rate: 3.2, wet: 0 })
    if ((this.sourceIn -= dt) < 0) {
      this.sourceIn = 0.25
      this.listen(cam)
    }
    for (const k of ['fall', 'stream', 'trickle'] as const) {
      const at = this.sources[k],
        d = at ? at.distanceTo(cam) : 1e9,
        near = clamp(1 - d / mixing[k][1], 0, 1)
      const shut = at && near > 0 && d > 2 && this.blocked(at)
      this.bed(k, k, near ** 1.7 * (shut ? 0.45 : 1), {
        at: at ?? zero,
        dull: shut ? 620 : 20000 * Math.exp(-d / 30),
        wet: 0.35,
        slow: 0.25,
      })
    }
    this.dripping(h, dt, cam)

    // ---- your body
    if (h.body.swim && !this.wasIn) this.play(h.body.vy < -3 ? 'splash' : 'wade')
    this.wasIn = h.body.swim
    if (h.dead) return
    if (h.body.swim && speed > 0.6 && (this.stroke -= dt) < 0) {
      this.stroke = any(0.85, 1.15)
      this.play('stroke', undefined, { gain: h.under ? 0.5 : 0.8 })
    }
    this.still += dt
    const strain = Math.max(1 - h.body.energy, h.choke, h.weak * 0.8, h.lit ? 0 : 0.3),
      mask = h.v.me!.mask
    if (!h.under && (this.breath -= dt) < 0) {
      if (mask) {
        const rate = 0.92 + strain * 0.4
        this.breath = 3.5 / rate
        this.play('mask', undefined, { gain: 0.45 + strain * 0.5, rate })
      } else {
        const span = 4.2 - strain * 2.9,
          rate = 0.85 + strain * 0.4
        this.breath = span * any(0.92, 1.08)
        if (strain > 0.18) {
          this.play('inhale', undefined, { gain: 0.1 + strain * 0.55, rate })
          this.play('exhale', undefined, {
            gain: 0.14 + strain * 0.75,
            rate,
            delay: Math.min(1.1, span * 0.42),
          })
        }
      }
    }
    const fear = Math.max(h.weak, threat * 0.9, h.v.me!.st === 'down' ? 1 : 0, h.v.me!.breath < 10 ? 0.8 : 0)
    if ((this.heart -= dt) < 0) {
      this.heart = 1.05 - fear * 0.5
      if (fear > 0.25) this.play('heart', undefined, { gain: fear * 0.8, rate: 1 + fear * 0.2, wet: 0 })
    }
    this.haunt(h, dt, speed, alone)
  }
  // Running water near enough to hear: the closest fall, the closest stretch of stream, and a small voice further along.
  private listen(cam: T.Vector3) {
    const n = this.cave.stratumAt(cam.y)
    let fall = mixing.fall[1],
      stream = mixing.stream[1],
      trickle = mixing.trickle[1]
    this.sources = {}
    for (let i = Math.max(0, n - 1); i <= n + 1; i++) {
      const s = this.cave.strata[i]
      if (!s) continue
      for (const r of s.rooms) {
        if (!r.pool) continue
        const p = new T.Vector3(r.pool.x + r.pool.r * 0.35, clamp(cam.y, r.pool.level, r.y), r.pool.z)
        if (r.kind === 'falls') {
          if (p.distanceTo(cam) < fall) {
            fall = p.distanceTo(cam)
            this.sources.fall = p
          }
        } else {
          const a = r.id * 2.4
          p.set(
            r.pool.x + Math.cos(a) * r.pool.r * 0.9,
            r.pool.level,
            r.pool.z + Math.sin(a) * r.pool.r * 0.9,
          )
          if (p.distanceTo(cam) < trickle) {
            trickle = p.distanceTo(cam)
            this.sources.trickle = p
          }
        }
      }
      for (const l of s.links) {
        if (!l.stream) continue
        for (let k = 1; k < l.path.length; k++) {
          seg.start.fromArray(l.path[k - 1])
          seg.end.fromArray(l.path[k])
          const p = seg.closestPointToPoint(cam, true, new T.Vector3())
          p.y -= 0.8
          const d = p.distanceTo(cam)
          if (d < stream) {
            stream = d
            this.sources.stream = p
          }
          if (d < 4 || d > trickle) continue
          trickle = d
          this.sources.trickle = p
        }
      }
    }
  }
  // Each drip falls from a real spot on the ceiling, with its own patience and its own note.
  private dripping(h: Here, dt: number, cam: T.Vector3) {
    if ((this.siteIn -= dt) < 0) {
      this.siteIn = 0.6
      this.sites = this.sites.filter((s) => Math.hypot(s.x - cam.x, s.y - cam.y, s.z - cam.z) < 26)
      if (this.sites.length < (h.biome === 'mine' ? 3 : h.biome === 'ice' ? 3 : 6)) {
        const r = rays[Math.floor(Math.random() * rays.length)],
          d = r[3] * any(0.25, 0.85),
          x = cam.x + r[0] * d,
          y = cam.y + r[1] * d,
          z = cam.z + r[2] * d,
          floor = this.cave.floorBelow(x, y, z, 30)
        if (d > 1.6 && floor !== undefined) {
          const level = this.cave.water(x, floor + 0.06, z),
            slow = Math.random()
          this.sites.push({
            x,
            y: level ?? floor,
            z,
            pool: level !== undefined,
            every: 1 + slow * slow * 9,
            next: any(0, 3),
            rate: any(0.75, 1.3),
          })
        }
      }
    }
    if (h.under || this.held > 0) return
    for (const s of this.sites) {
      if ((s.next -= dt) > 0) continue
      s.next = s.every * any(0.94, 1.06)
      this.play(s.pool ? 'drip' : 'plip', s, { rate: s.rate })
    }
  }
  // Long silences, then one thing. It never repeats itself soon, and it keeps quiet while something real is happening.
  private haunt(h: Here, dt: number, speed: number, alone: boolean) {
    const { depth } = this
    // It stops when you move.
    if (speed > 0.9) for (const v of this.voices) if (v.name === 'chitter' && v.level > 0) v.level = 0
    if (this.busy > 0 || h.under) return
    // Feet behind you that take two more steps than yours did.
    this.shadow -= dt
    if (
      this.walked > 9 &&
      this.still > 0.34 &&
      this.still < 0.6 &&
      speed < 0.25 &&
      this.shadow < 0 &&
      depth > 45
    ) {
      this.shadow = any(140, 300) / (alone ? 1.5 : 1)
      const back = new T.Vector3(0, 0, 1).applyQuaternion(this.w.camera.quaternion).setY(0).normalize(),
        far = Math.min(8, this.cave.ray(h.focus.x, h.focus.y + 1, h.focus.z, back.x, 0, back.z, 8) - 0.5)
      if (far > 3)
        for (const i of [0, 1])
          this.play(
            this.stepped,
            {
              x: h.focus.x + back.x * (far - i * 0.7),
              y: h.focus.y,
              z: h.focus.z + back.z * (far - i * 0.7),
            },
            { gain: 0.55 - i * 0.15, delay: 0.1 + i * 0.52, rate: 0.86 },
          )
      this.held = 4
    }
    if (this.still > 1.5) this.walked = 0
    if (this.next && this.held <= 0.4) {
      const o = this.next
      this.next = undefined
      this.omen(o)
    }
    if ((this.omenIn -= dt) > 0) return
    this.omenIn = any(48, 110) / (1 + depth / 260 + (alone ? 0.45 : 0) + (h.lit ? 0 : 0.5))
    const list = omens.filter(
        (o) =>
          depth >= o.from &&
          (!o.biome || o.biome === h.biome) &&
          !this.past.includes(o.n) &&
          (o.n !== 'chitter' || speed < 0.5),
      ),
      // Stranger things weigh more the further down you are.
      weight = (o: Omen) => o.odds * (o.held ? 0.5 + depth / 160 + (alone ? 0.4 : 0) : 1)
    let roll = Math.random() * list.reduce((a, o) => a + weight(o), 0)
    const o = list.find((o) => (roll -= weight(o)) <= 0)
    // Near the top there is little to choose from, so the oldest becomes possible again.
    if (!o) return void this.past.shift()
    this.past.push(o.n)
    if (this.past.length > 3) this.past.shift()
    if (!o.held) return this.omen(o)
    this.next = o
    this.held = o.held + 0.4
  }
  private omen(o: Omen) {
    // Down an open passage when there is one, otherwise through the rock.
    const ways = rays.filter((r) => r[3] > o.near * 0.6 && Math.abs(r[1]) < 0.75),
      r =
        ways.length && Math.random() < 0.75
          ? ways[Math.floor(Math.random() * ways.length)]
          : rays[Math.floor(Math.random() * rays.length)]
    this.play(o.n, this.along(r, any(o.near, o.far)), { rate: any(0.9, 1.08) })
  }
  dispose() {
    this.worker?.terminate()
    this.worker = undefined
    for (const b of this.beds.values()) b.src.stop()
    this.beds.clear()
    this.w.audio.space = undefined
    this.w.audio.hall = 0
  }
}
const rel = new T.Vector3(),
  zero = new T.Vector3(),
  seg = new T.Line3()
