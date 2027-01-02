// Pure sound synthesis, run inside sound.worker.ts. Water is a sum of ringing bubbles, rock and metal are struck modes,
// voices are a glottal pulse through a throat. Nothing here touches the page, so nothing here can make a frame late.
type Fn = (u: number) => number
type Of = number | Fn
const tau = Math.PI * 2
const val = (v: Of, u: number) => (typeof v === 'number' ? v : v(u))
export const sweep =
  (a: number, b: number): Fn =>
  (u) =>
    a * (b / a) ** u
// Attack and release as shares of the length, with a power curve on the way out.
const env =
  (a: number, r: number, p = 1.5): Fn =>
  (u) =>
    u < a ? u / a : u > 1 - r ? ((1 - u) / r) ** p : 1
const fall =
  (a: number, p = 3): Fn =>
  (u) =>
    u < a ? u / a : (1 - (u - a) / (1 - a)) ** p
type Band = 'band' | 'low' | 'high'
type Mode = [hz: number, decay: number, gain: number]

export class Tape {
  readonly n: number
  readonly c: Float32Array<ArrayBuffer>[]
  private seed: number
  constructor(
    readonly sr: number,
    readonly secs: number,
    channels: number,
    seed: number,
    readonly loop = false,
  ) {
    this.n = Math.floor(sr * secs)
    this.c = Array.from({ length: channels }, () => new Float32Array(this.n))
    this.seed = seed * 7919 + 13
  }
  r = () => {
    this.seed = (this.seed + 0x6d2b79f5) >>> 0
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  rr = (a: number, b: number) => a + (b - a) * this.r()
  // Write a short event of `len` samples. Loops wrap round, one-shots stop at the end.
  private stamp(at: number, len: number, pan: number, f: (i: number) => number) {
    const i0 = Math.floor(at * this.sr),
      two = this.c.length > 1,
      gl = two ? Math.cos(((pan + 1) * Math.PI) / 4) * 1.41 : 1,
      gr = two ? Math.sin(((pan + 1) * Math.PI) / 4) * 1.41 : 1,
      [l, r] = this.c
    for (let i = 0; i < len; i++) {
      let k = i0 + i
      if (k >= this.n) {
        if (!this.loop) return
        k %= this.n
      }
      if (k < 0) continue
      const v = f(i)
      l[k] += v * gl
      if (two) r[k] += v * gr
    }
  }
  // One air bubble of radius `mm`. Small ones ring high and die fast. Near the surface the pitch climbs (van den Doel, 2005).
  bubble(at: number, mm: number, gain: number, rise = 0.1, pan = 0) {
    const r = mm / 1000,
      f = 3 / r,
      d = 0.13 / r + 0.0072 * r ** -1.5,
      sigma = rise * d,
      { sr } = this
    if (f > sr * 0.42) return
    const len = Math.min(sr * 0.6, (5.5 / d) * sr),
      k = Math.exp(-d / sr)
    let a = gain * Math.min(1.3, (mm / 4) ** 0.55)
    this.stamp(at, len, pan, (i) => {
      const t = i / sr
      a *= k
      return a * Math.min(1, t * f * 0.7) * Math.sin(tau * f * (1 + Math.min(0.9, sigma * t * 0.5)) * t)
    })
  }
  // Radii follow a power law, as they do in a real brook.
  radius(lo: number, hi: number, slope = 2) {
    const e = 1 - slope
    return (lo ** e + this.r() * (hi ** e - lo ** e)) ** (1 / e)
  }
  // Something struck: a handful of decaying partials.
  modes(at: number, list: Mode[], gain: number, pan = 0, soft = 0.0004) {
    const { sr } = this
    for (const [f, d, g] of list) {
      if (f > sr * 0.45) continue
      // A ringing two-pole filter, which is far cheaper than a sine per sample.
      const r = Math.exp(-1 / (sr * d)),
        b = 2 * r * Math.cos((tau * f) / sr)
      let y1 = 0,
        y2 = -Math.sin((tau * f) / sr) / r
      this.stamp(at, Math.min(this.n * (this.loop ? 1 : 2), d * 6.5 * sr), pan, (i) => {
        const y = b * y1 - r * r * y2
        y2 = y1
        y1 = y
        return gain * g * Math.min(1, i / sr / soft) * y2
      })
    }
  }
  // A grain of grit: a noisy tick with a little pitch.
  grain(at: number, f: number, d: number, gain: number, pan = 0) {
    const { sr } = this,
      w = (tau * Math.min(f, sr * 0.44)) / sr,
      p = this.r() * tau
    this.stamp(
      at,
      d * 5 * sr,
      pan,
      (i) => gain * Math.exp(-i / sr / d) * (Math.sin(w * i + p) * 0.6 + (this.r() - 0.5) * 0.8),
    )
  }
  grit(
    at: number,
    secs: number,
    n: number,
    f: [number, number],
    d: [number, number],
    gain: number,
    shape: Fn = () => 1,
    width = 0.5,
  ) {
    for (let i = 0; i < n; i++) {
      const u = this.r()
      this.grain(
        at + u * secs,
        this.rr(...f),
        this.rr(...d),
        gain * shape(u) * this.rr(0.15, 1) ** 2,
        this.rr(-width, width),
      )
    }
  }
  // Filtered noise. `colour` darkens it: 0 is white, 1 is brown. In a loop the seam is cross-faded away.
  hiss(
    at: number,
    secs: number,
    gain: Of,
    f: Of,
    q: Of = 0.8,
    type: Band = 'band',
    o: { colour?: number; pan?: Of; wide?: boolean } = {},
  ) {
    const { sr } = this,
      whole = this.loop && secs >= this.secs - 0.001,
      len = Math.floor(secs * sr),
      over = whole ? Math.floor(sr * 0.8) : 0,
      colour = o.colour ?? 0,
      tracks = o.wide && this.c.length > 1 ? 2 : 1
    for (let track = 0; track < tracks; track++) {
      const out = new Float32Array(len + over)
      let s1 = 0,
        s2 = 0,
        brown = 0,
        g = 0,
        k = 1,
        a = 1,
        level = 0
      for (let i = 0; i < out.length; i++) {
        if (i % 16 === 0) {
          const u = (i % len) / len
          g = Math.tan((Math.PI * Math.min(sr * 0.45, val(f, u))) / sr)
          k = 1 / val(q, u)
          a = 1 / (1 + g * (g + k))
          level = val(gain, u)
        }
        const white = this.r() * 2 - 1
        brown += (white - brown) * 0.04
        const x = white * (1 - colour) + brown * 5 * colour,
          v1 = a * (s1 + g * (x - s2)),
          v2 = s2 + g * v1
        s1 = 2 * v1 - s1
        s2 = 2 * v2 - s2
        out[i] = level * (type === 'low' ? v2 : type === 'band' ? v1 * k : x - k * v1 - v2)
      }
      for (let i = 0; i < over; i++) {
        const u = (i / over) * Math.PI * 0.5
        out[i] = out[i] * Math.sin(u) + out[len + i] * Math.cos(u)
      }
      const pan = o.pan
      if (tracks > 1) this.stamp(at, len, track ? 1 : -1, (i) => out[i] * 0.72)
      else if (typeof pan === 'function')
        for (let j = 0; j < len; j += 256)
          this.stamp(at + j / sr, Math.min(256, len - j), pan(j / len), (i) => out[j + i])
      else this.stamp(at, len, pan ?? 0, (i) => out[i])
    }
  }
  // A throat: glottal pulses and breath through moving formants.
  voice(
    at: number,
    secs: number,
    o: {
      f0: Of
      shape: (u: number) => number[]
      gain: Of
      breath: Of
      rough?: number
      pan?: number
      sharp?: number
      bright?: number
    },
  ) {
    const { sr } = this,
      len = Math.floor(secs * sr),
      out = new Float32Array(len),
      z = [0, 0, 0, 0, 0, 0, 0, 0],
      co = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      widths = [75, 95, 140, 210],
      levels = [1, 0.62, 0.34, 0.2]
    let phase = 0,
      old = 0,
      step = 0,
      breath = 0,
      level = 0,
      wobble = 0
    for (let i = 0; i < len; i++) {
      if (i % 24 === 0) {
        const u = i / len,
          f = o.shape(u)
        wobble += (this.r() - 0.5 - wobble * 0.1) * 0.25
        step = (val(o.f0, u) * (1 + wobble * (o.rough ?? 0.02))) / sr
        breath = val(o.breath, u)
        level = val(o.gain, u)
        for (let k = 0; k < 4; k++) {
          const w = (k > 1 ? 1.6 : 1) * widths[k] * (1 + breath),
            r = Math.exp((-Math.PI * w) / sr)
          co[k * 3] = 2 * r * Math.cos((tau * Math.min(sr * 0.45, f[k] ?? 3500)) / sr)
          co[k * 3 + 1] = -r * r
          co[k * 3 + 2] = (1 - r) * levels[k] * (k % 2 ? -1 : 1) * (o.bright ?? 1.3) ** k
        }
      }
      phase += step
      if (phase >= 1) phase -= 1
      const flow =
          phase < 0.4
            ? 0.5 * (1 - Math.cos((Math.PI * phase) / 0.4))
            : phase < 0.56
              ? Math.cos((Math.PI * (phase - 0.4)) / 0.32)
              : 0,
        x =
          ((flow - old) / Math.max(1e-5, step)) * 0.16 * (1 - breath) * (o.sharp ?? 1) +
          (this.r() * 2 - 1) * breath * 0.5
      old = flow
      let y = 0
      for (let k = 0; k < 4; k++) {
        const v = x * co[k * 3 + 2] + co[k * 3] * z[k * 2] + co[k * 3 + 1] * z[k * 2 + 1]
        z[k * 2 + 1] = z[k * 2]
        z[k * 2] = v
        y += v
      }
      out[i] = y * level
    }
    this.stamp(at, len, o.pan ?? 0, (i) => out[i] * 6)
  }
  // Something sticking and slipping: pulses at an uneven rate ringing a few hollow bodies.
  stick(at: number, secs: number, rate: Of, jitter: number, bodies: Mode[], gain: Of) {
    for (let t = 0; t < secs;) {
      const u = t / secs
      this.modes(
        at + t,
        bodies.map(([f, d, g]) => [f * this.rr(0.97, 1.03), d, g]),
        val(gain, u) * this.rr(0.5, 1),
        0,
        0.002,
      )
      t += (1 / val(rate, u)) * this.rr(1 - jitter, 1 + jitter)
    }
  }
  // Darken and soften what is already on the tape. Used for anything far away.
  far(hz: number, poles = 2) {
    const k = 1 - Math.exp((-tau * hz) / this.sr)
    for (const d of this.c)
      for (let p = 0; p < poles; p++) {
        let y = 0
        for (let i = 0; i < d.length; i++) d[i] = y += (d[i] - y) * k
      }
  }
  // Same loudness for everything: a target RMS over the sounding part, then a soft ceiling so no peak passes 0.9.
  finish(rms = 0.16) {
    const block = Math.max(1, Math.floor(this.sr * 0.05)),
      sums: number[] = []
    for (const d of this.c) {
      let mean = 0
      for (const v of d) mean += v
      mean /= d.length
      for (let i = 0; i < d.length; i++) d[i] -= mean
      for (let i = 0; i < d.length; i += block) {
        let s = 0
        for (let j = i; j < Math.min(d.length, i + block); j++) s += d[j] * d[j]
        sums.push(s / block)
      }
    }
    sums.sort((a, b) => b - a)
    const loud = Math.sqrt(
        sums.slice(0, Math.max(1, Math.ceil(sums.length * 0.3))).reduce((a, b) => a + b, 0) /
          Math.max(1, Math.ceil(sums.length * 0.3)),
      ),
      g = rms / Math.max(1e-6, loud),
      tail = Math.floor(this.sr * 0.012)
    for (const d of this.c)
      for (let i = 0; i < d.length; i++) {
        const v = d[i] * g,
          m = Math.abs(v)
        d[i] = m < 0.5 ? v : Math.sign(v) * (0.5 + 0.4 * Math.tanh((m - 0.5) / 0.4))
        if (!this.loop && i > d.length - tail) d[i] *= (d.length - i) / tail
      }
  }
}

// ---------------------------------------------------------------- pieces shared by several sounds
const metal = (t: Tape, base: number, d: number): Mode[] =>
  [1, 1.63, 2.41, 3.37, 4.72].map((k, i) => [
    base * k * t.rr(0.985, 1.015),
    d / (1 + i * 0.55),
    1 / (1 + i * 0.6),
  ])
const stone = (t: Tape, size: number): Mode[] =>
  [1, 1.9, 3.3, 5.2].map((k, i) => [
    (620 / size) * k * t.rr(0.9, 1.1),
    0.012 * size ** 0.6 * (1 - i * 0.15),
    1 / (1 + i * 0.5),
  ])
function rock(t: Tape, at: number, size: number, gain: number, pan = 0) {
  t.modes(at, stone(t, size), gain, pan)
  t.hiss(at, 0.05 + size * 0.035, (u) => gain * 0.9 * fall(0.03, 3)(u), 2400 / size, 0.7, 'low', { pan })
  t.grit(
    at,
    0.05 + size * 0.05,
    Math.ceil(4 + size * 4),
    [1400 / size ** 0.4, 5200 / size ** 0.4],
    [0.001, 0.004],
    gain * 0.5,
    (u) => 1 - u,
    0.3,
  )
}
function foot(t: Tape, at: number, weight: number, dull: number) {
  t.modes(
    at,
    [
      [84 * t.rr(0.9, 1.1), 0.03, 0.34],
      [172 * t.rr(0.9, 1.1), 0.02, 0.3],
      [330 * t.rr(0.9, 1.1), 0.012, 0.16],
    ],
    weight,
    0,
    0.004,
  )
  t.hiss(at, 0.06, (u) => weight * 1.5 * fall(0.12, 2.4)(u), dull, 0.7, 'low')
}
const vowels: Record<string, number[]> = {
  a: [740, 1180, 2500, 3500],
  e: [610, 1820, 2560, 3500],
  i: [300, 2250, 3000, 3600],
  o: [480, 860, 2450, 3300],
  u: [320, 800, 2250, 3200],
  x: [500, 1480, 2450, 3400],
}
const glide =
  (list: [number, string][], scale = 1) =>
  (u: number) => {
    let i = 0
    while (i < list.length - 2 && u > list[i + 1][0]) i++
    const [a, x] = list[i],
      [b, y] = list[i + 1],
      k = Math.min(1, Math.max(0, (u - a) / (b - a)))
    return vowels[x].map((v, n) => (v + (vowels[y][n] - v) * k * k * (3 - 2 * k)) * scale)
  }
const breeze =
  (a: number, b: number, n: number, p = 0): Fn =>
  (u) =>
    a + (b - a) * (0.5 + 0.28 * Math.sin(tau * (u * n + p)) + 0.22 * Math.sin(tau * (u * (n + 2) + p * 2.7)))

// ---------------------------------------------------------------- the list
type Def = {
  n: number
  sr: number
  secs: number
  ch?: 2
  loop?: true
  rms?: number
  f: (t: Tape, i: number) => void
}
const wet = 32000,
  fine = 48000,
  mid = 24000,
  dark = 16000
const spray = (
  t: Tape,
  secs: number,
  n: number,
  r: [number, number],
  gain: number,
  shape: Fn,
  slope = 1.8,
) => {
  for (let i = 0; i < n; i++) {
    const u = t.r()
    t.bubble(
      u * secs,
      t.radius(r[0], r[1], slope),
      gain * shape(u) * t.rr(0.2, 1) ** 2,
      t.r() < 0.35 ? t.rr(0.05, 0.14) : 0.01,
      t.rr(-0.7, 0.7),
    )
  }
}
// Water finding its way into a hollow: a run of large bubbles, each a little higher than the last.
const gurgle = (t: Tape, at: number, gain: number, size: number) => {
  const n = 3 + Math.floor(t.r() * 7),
    pan = t.rr(-0.6, 0.6)
  let s = at
  for (let i = 0; i < n; i++) {
    t.bubble(s, size * (1 - (i / n) * 0.45) * t.rr(0.85, 1.15), gain * t.rr(0.5, 1), t.rr(0.08, 0.2), pan)
    s += t.rr(0.022, 0.075)
  }
}
export const bank = {
  // ---- water, looping
  trickle: {
    n: 2,
    sr: wet,
    secs: 6,
    ch: 2,
    loop: true,
    f: (t) => {
      spray(t, t.secs, 520, [0.9, 4], 0.4, () => 1)
      for (let i = 0; i < 22; i++) gurgle(t, t.r() * t.secs, 0.2, t.rr(2.4, 5.5))
      t.hiss(0, t.secs, breeze(0.006, 0.02, 2), 3600, 0.6, 'band', { wide: true })
    },
  },
  stream: {
    n: 1,
    sr: wet,
    secs: 10,
    ch: 2,
    loop: true,
    f: (t) => {
      spray(t, t.secs, 6000, [0.9, 6], 0.34, breeze(0.55, 1, 3))
      for (let i = 0; i < 90; i++) gurgle(t, t.r() * t.secs, 0.15, t.rr(4, 11))
      t.hiss(0, t.secs, breeze(0.06, 0.13, 3), breeze(900, 1900, 2, 0.3), 0.5, 'band', { wide: true })
      t.hiss(0, t.secs, breeze(0.04, 0.08, 4, 0.5), 4200, 0.5, 'band', { wide: true })
      t.hiss(0, t.secs, breeze(0.02, 0.05, 2, 0.6), 260, 0.7, 'low', { wide: true, colour: 0.6 })
    },
  },
  fall: {
    n: 1,
    sr: wet,
    secs: 9,
    ch: 2,
    loop: true,
    rms: 0.19,
    f: (t) => {
      spray(t, t.secs, 11000, [0.8, 6], 0.3, () => 1)
      for (let i = 0; i < 60; i++) gurgle(t, t.r() * t.secs, 0.2, t.rr(7, 17))
      t.hiss(0, t.secs, breeze(0.3, 0.42, 4), 950, 0.4, 'band', { wide: true })
      t.hiss(0, t.secs, breeze(0.2, 0.32, 5, 0.4), 3400, 0.45, 'band', { wide: true })
      t.hiss(0, t.secs, breeze(0.14, 0.26, 3, 0.2), 130, 0.8, 'low', { wide: true, colour: 0.9 })
    },
  },
  under: {
    n: 1,
    sr: dark,
    secs: 11,
    ch: 2,
    loop: true,
    f: (t) => {
      t.hiss(0, t.secs, breeze(0.4, 0.8, 2), breeze(90, 210, 3, 0.2), 0.9, 'low', { wide: true, colour: 0.9 })
      t.hiss(0, t.secs, breeze(0.01, 0.05, 2, 0.5), breeze(300, 560, 2), 2.5, 'band', { wide: true })
      for (let i = 0; i < 34; i++) gurgle(t, t.r() * t.secs, 0.3, t.rr(8, 24))
    },
  },
  // The cave at rest. Barely there, so that everything else is heard against almost nothing.
  air: {
    n: 1,
    sr: dark,
    secs: 12,
    ch: 2,
    loop: true,
    f: (t) => {
      t.hiss(0, t.secs, breeze(0.3, 0.7, 2), breeze(110, 210, 3, 0.1), 1.1, 'low', {
        wide: true,
        colour: 0.8,
      })
      t.hiss(0, t.secs, breeze(0, 0.09, 3, 0.6), breeze(300, 620, 2, 0.3), 3.2, 'band', { wide: true })
    },
  },
  buzz: {
    n: 1,
    sr: wet,
    secs: 3,
    loop: true,
    f: (t) => {
      for (let k = 1; k < 16; k++) t.modes(0, [[120 * k, 1e9, (k % 2 ? 1 : 0.45) / k ** 0.9]], 0.14)
      for (let i = 0; i < 90; i++) t.grain(t.r() * 3, t.rr(1800, 7000), 0.0012, t.rr(0.1, 0.6))
    },
  },
  // ---- water, single
  drip: {
    n: 8,
    sr: wet,
    secs: 0.5,
    f: (t, i) => {
      t.grain(0, 4200, 0.0006, 0.12)
      const r = 1.5 + ((i * 0.37) % 1) * 3.2,
        at = t.rr(0.012, 0.03)
      t.bubble(at, r, 1, t.rr(0.12, 0.2))
      if (i % 2) t.bubble(at + t.rr(0.05, 0.11), r * t.rr(0.5, 0.75), 0.5, 0.12)
      spray(t, 0.18, 8, [0.9, 2], 0.14, (u) => 1 - u)
    },
  },
  plip: {
    n: 6,
    sr: wet,
    secs: 0.22,
    f: (t) => {
      t.hiss(0, 0.02, (u) => fall(0.05, 3)(u), t.rr(2200, 3800), 1.4)
      t.modes(0, [[t.rr(800, 1500), 0.006, 0.5]], 1)
      spray(t, 0.1, 9, [0.8, 1.9], 0.4, (u) => 1 - u)
    },
  },
  wade: {
    n: 7,
    sr: wet,
    secs: 1,
    f: (t) => {
      const push = (u: number) => Math.sin(Math.PI * Math.min(1, u * 1.5)) ** 1.5 * (u < 0.67 ? 1 : 0)
      t.hiss(0, 0.8, (u) => 0.5 * push(u), sweep(500, t.rr(1500, 2400)), 0.6)
      t.hiss(0, 0.7, (u) => 0.5 * push(u), 190, 0.8, 'low', { colour: 0.7 })
      spray(t, 0.9, 260, [0.9, 7], 0.5, (u) => push(u) + 0.12 * (1 - u))
      for (let i = 0; i < 4; i++) gurgle(t, t.rr(0.1, 0.55), 0.26, t.rr(5, 10))
      for (let i = 0; i < 7; i++) t.bubble(t.rr(0.5, 0.95), t.rr(1.2, 3), 0.35, 0.14)
    },
  },
  puddle: {
    n: 5,
    sr: wet,
    secs: 0.45,
    f: (t) => {
      foot(t, 0, 0.5, 420)
      t.hiss(0, 0.14, (u) => 0.5 * fall(0.1, 2)(u), sweep(2600, 1100), 0.6)
      spray(t, 0.3, 46, [1, 4.5], 0.45, (u) => (1 - u) ** 2)
    },
  },
  stroke: {
    n: 5,
    sr: wet,
    secs: 1.3,
    f: (t) => {
      const pull: Fn = (u) => Math.sin(Math.PI * u) ** 2
      t.hiss(0, 1.1, (u) => 0.4 * pull(u), sweep(420, 1300), 0.7)
      t.hiss(0, 1.1, (u) => 0.55 * pull(u), 150, 0.8, 'low', { colour: 0.8 })
      spray(t, 1.2, 190, [1.1, 9], 0.45, pull)
      for (let i = 0; i < 6; i++) gurgle(t, t.rr(0.2, 0.9), 0.26, t.rr(6, 14))
      for (let i = 0; i < 9; i++) t.bubble(t.rr(0.7, 1.2), t.rr(1.2, 3), 0.3, 0.14)
    },
  },
  splash: {
    n: 2,
    sr: wet,
    secs: 2.4,
    ch: 2,
    f: (t) => {
      t.modes(
        0,
        [
          [68, 0.1, 0.8],
          [124, 0.06, 0.6],
        ],
        0.8,
        0,
        0.006,
      )
      t.hiss(0, 0.5, (u) => 2 * fall(0.03, 2.5)(u), sweep(3200, 500), 0.5, 'band', { wide: true })
      t.hiss(0.05, 1, (u) => 0.9 * fall(0.2, 2)(u), sweep(1500, 420), 0.6, 'band', { wide: true })
      // The cavity closes a moment later and throws up the column.
      for (let i = 0; i < 9; i++) gurgle(t, 0.1 + t.r() * 0.7, 0.45, t.rr(9, 22))
      spray(t, 2.2, 900, [0.9, 9], 0.55, (u) => (u < 0.06 ? u / 0.06 : (1 - u) ** 2.2))
      for (let i = 0; i < 26; i++) t.bubble(t.rr(0.5, 2.2), t.rr(1.1, 3.4), 0.3, 0.14, t.rr(-0.8, 0.8))
    },
  },
  // ---- moving over things
  rock: {
    n: 8,
    sr: fine,
    secs: 0.34,
    f: (t) => {
      const toe = t.rr(0.07, 0.12)
      foot(t, 0, 0.75, t.rr(380, 620))
      foot(t, toe, 0.3, 900)
      t.grit(0, 0.05, 16, [1500, 5200], [0.0008, 0.003], 0.32)
      t.grit(toe * 0.6, 0.14, 46, [2200, 7600], [0.0006, 0.002], 0.24, (u) => 1 - u)
      for (let i = 0; i < 5; i++) t.bubble(t.rr(0.01, 0.16), t.rr(1, 2.4), 0.14, 0.1)
    },
  },
  gravel: {
    n: 7,
    sr: fine,
    secs: 0.45,
    f: (t) => {
      foot(t, 0, 0.5, 420)
      t.grit(0, 0.3, 190, [1100, 6200], [0.001, 0.0045], 0.5, (u) => (u < 0.1 ? u * 10 : (1 - u) ** 1.3))
      for (let i = 0; i < 4; i++) t.modes(t.rr(0, 0.25), stone(t, t.rr(0.25, 0.5)), 0.2)
    },
  },
  mud: {
    n: 6,
    sr: wet,
    secs: 0.6,
    f: (t) => {
      foot(t, 0, 0.7, 260)
      t.hiss(0, 0.3, (u) => 0.5 * fall(0.25, 1.6)(u), sweep(900, 330), 1.6)
      for (let i = 0; i < 26; i++) t.bubble(t.rr(0.02, 0.28), t.rr(2, 8), 0.22, 0.02)
      // Suction letting go
      for (let i = 0; i < 12; i++) t.bubble(0.34 + i * 0.011, 9 - i * 0.5, 0.28, 0.15)
      t.hiss(0.34, 0.14, (u) => 0.24 * fall(0.3, 2)(u), sweep(500, 1500), 2)
    },
  },
  wood: {
    n: 6,
    sr: wet,
    secs: 0.8,
    f: (t, i) => {
      const f = t.rr(92, 118)
      t.modes(
        0,
        [
          [f, 0.06, 0.5],
          [f * 2.3, 0.05, 0.8],
          [f * 3.9, 0.03, 0.7],
          [f * 6.1, 0.016, 0.4],
        ],
        0.8,
        0,
        0.002,
      )
      t.hiss(0, 0.05, (u) => 0.5 * fall(0.1, 3)(u), 700, 0.7, 'low')
      if (i % 2)
        t.stick(
          t.rr(0.1, 0.2),
          0.42,
          sweep(t.rr(40, 60), t.rr(70, 110)),
          0.3,
          [
            [410, 0.012, 0.6],
            [930, 0.008, 0.5],
            [1750, 0.004, 0.3],
          ],
          (u) => 0.13 * Math.sin(Math.PI * u),
        )
    },
  },
  ice: {
    n: 6,
    sr: fine,
    secs: 0.42,
    f: (t) => {
      foot(t, 0, 0.55, 520)
      t.grit(0, 0.22, 210, [2800, 11000], [0.0006, 0.0022], 0.46, (u) => (1 - u) ** 1.2)
      t.stick(
        0.03,
        0.13,
        sweep(260, 190),
        0.15,
        [
          [1900, 0.004, 0.4],
          [3300, 0.003, 0.3],
        ],
        (u) => 0.12 * (1 - u),
      )
    },
  },
  climb: {
    n: 5,
    sr: wet,
    secs: 0.7,
    f: (t) => {
      // Loaded rope, a gloved hand, cloth
      t.stick(
        0.05,
        0.45,
        sweep(t.rr(46, 60), t.rr(85, 120)),
        0.35,
        [
          [280, 0.01, 0.7],
          [720, 0.008, 0.6],
          [1500, 0.005, 0.4],
        ],
        (u) => 0.16 * Math.sin(Math.PI * u),
      )
      t.hiss(
        0,
        0.5,
        (u) => 0.3 * env(0.3, 0.6)(u) * (0.7 + 0.3 * Math.sin(u * 60)),
        breeze(900, 2200, 2),
        0.7,
      )
      foot(t, 0.02, 0.25, 500)
    },
  },
  rung: {
    n: 4,
    sr: wet,
    secs: 0.6,
    f: (t) => {
      const f = t.rr(210, 260)
      t.modes(
        0,
        [
          [f, 0.06, 1],
          [f * 2.76, 0.035, 0.5],
          [f * 5.4, 0.016, 0.3],
        ],
        0.6,
        0,
        0.0015,
      )
      t.hiss(0.05, 0.35, (u) => 0.16 * env(0.4, 0.5)(u), 1700, 0.7)
    },
  },
  crawl: {
    n: 7,
    sr: wet,
    secs: 0.95,
    f: (t) => {
      const drag: Fn = (u) =>
        Math.sin(Math.PI * u) ** 1.3 * (0.65 + 0.35 * Math.sin(u * 41) * Math.sin(u * 17))
      t.hiss(0, 0.75, (u) => 0.55 * drag(u), breeze(700, 1900, 2, t.r()), 0.7)
      t.hiss(0.05, 0.6, (u) => 0.25 * drag(u), 4200, 0.8)
      t.grit(0.08, 0.6, 130, [1300, 6500], [0.0007, 0.003], 0.35, (u) => Math.sin(Math.PI * u))
      foot(t, t.rr(0.55, 0.7), 0.6, 330)
    },
  },
  // ---- your own body
  inhale: {
    n: 4,
    sr: wet,
    secs: 1.1,
    f: (t) =>
      t.voice(0, 1.05, {
        f0: 100,
        breath: 1,
        bright: 2.6,
        gain: (u) => Math.sin(Math.PI * u ** 0.8) ** 1.4,
        shape: glide(
          [
            [0, 'x'],
            [1, 'i'],
          ],
          t.rr(0.95, 1.1),
        ),
      }),
  },
  exhale: {
    n: 4,
    sr: wet,
    secs: 1.4,
    f: (t) =>
      t.voice(0, 1.3, {
        f0: 90,
        bright: 2,
        breath: (u) => (u > 0.1 && u < 0.35 ? 0.985 : 1),
        gain: (u) => fall(0.18, 1.8)(u),
        shape: glide(
          [
            [0, 'a'],
            [0.5, 'x'],
            [1, 'u'],
          ],
          t.rr(0.85, 1),
        ),
      }),
  },
  mask: {
    n: 2,
    sr: wet,
    secs: 2.6,
    f: (t) => {
      t.hiss(0, 1, (u) => 0.5 * Math.sin(Math.PI * u) ** 1.2, breeze(850, 1150, 1), 2.4)
      t.modes(
        1.02,
        [
          [240, 0.02, 1],
          [1250, 0.006, 0.6],
        ],
        0.35,
      )
      t.hiss(1.15, 1.3, (u) => 0.7 * fall(0.15, 1.5)(u), sweep(520, 360), 1.8)
      t.hiss(1.15, 1.3, (u) => 0.12 * fall(0.15, 1.5)(u) * (0.5 + 0.5 * Math.sin(u * 190)), 2100, 1)
    },
  },
  heart: {
    n: 2,
    sr: dark,
    secs: 0.6,
    f: (t) => {
      const beat = (at: number, f: number, g: number) => {
        t.modes(
          at,
          [
            [f, 0.045, 1],
            [f * 1.7, 0.028, 0.45],
          ],
          g,
          0,
          0.018,
        )
        t.hiss(at, 0.13, (u) => g * 0.5 * Math.sin(Math.PI * u) ** 2, 95, 0.9, 'low', { colour: 0.5 })
      }
      beat(0, 46, 1)
      beat(0.27, 58, 0.62)
    },
  },
  gasp: {
    n: 3,
    sr: wet,
    secs: 1,
    f: (t) => {
      t.voice(0, 0.75, {
        f0: sweep(150, 260),
        bright: 2,
        breath: (u) => 0.93 + u * 0.07,
        gain: (u) => fall(0.35, 1.3)(u) * 1.2,
        shape: glide(
          [
            [0, 'u'],
            [0.4, 'a'],
            [1, 'a'],
          ],
          1.05,
        ),
      })
    },
  },
  hurt: {
    n: 4,
    sr: wet,
    secs: 0.6,
    f: (t) => {
      const p = t.rr(135, 185)
      t.voice(0, 0.42, {
        f0: sweep(p * 1.25, p * 0.72),
        breath: (u) => 0.25 + u * 0.6,
        rough: 0.09,
        bright: 3.4,
        gain: (u) => fall(0.07, 1.9)(u),
        shape: glide([
          [0, 'x'],
          [0.4, 'a'],
          [1, 'x'],
        ]),
      })
    },
  },
  shout: {
    n: 3,
    sr: wet,
    secs: 1.15,
    f: (t, i) => {
      const p = [205, 232, 190][i % 3]
      t.voice(0, 0.12, { f0: p, breath: 1, bright: 2.5, gain: env(0.4, 0.5), shape: () => vowels.e })
      t.voice(0.07, 0.95, {
        f0: (u) => p * (1 + 0.42 * Math.sin(Math.PI * Math.min(1, u * 1.35)) - 0.18 * u),
        breath: (u) => 0.12 + 0.3 * u * u,
        rough: 0.035,
        sharp: 1.3,
        bright: 4.5,
        gain: (u) => env(0.06, 0.45, 1.4)(u),
        shape:
          i === 1
            ? glide([
                [0, 'a'],
                [0.3, 'o'],
                [1, 'u'],
              ])
            : glide([
                [0, 'e'],
                [0.35, 'e'],
                [0.7, 'i'],
                [1, 'i'],
              ]),
      })
    },
  },
  // Close to your own shout, but the throat is too long and the breath comes first.
  answer: {
    n: 3,
    sr: mid,
    secs: 2.1,
    f: (t, i) => {
      const p = [148, 161, 137][i % 3]
      t.voice(0, 0.5, {
        f0: p,
        breath: 1,
        gain: (u) => 0.45 * env(0.5, 0.5)(u),
        shape: glide(
          [
            [0, 'x'],
            [1, 'e'],
          ],
          0.8,
        ),
      })
      t.voice(0.3, 1.6, {
        f0: (u) => p * (1 + 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.1)) + 0.02 * Math.sin(u * 46)),
        breath: (u) => 0.3 + 0.5 * u,
        rough: 0.11,
        bright: 3.4,
        gain: env(0.24, 0.6, 1.5),
        shape:
          i === 1
            ? glide(
                [
                  [0, 'a'],
                  [0.3, 'o'],
                  [1, 'u'],
                ],
                0.8,
              )
            : glide(
                [
                  [0, 'e'],
                  [0.55, 'e'],
                  [1, 'i'],
                ],
                0.78,
              ),
      })
      t.far(1700)
    },
  },
  thump: {
    n: 4,
    sr: wet,
    secs: 0.6,
    f: (t) => {
      t.modes(
        0,
        [
          [62, 0.05, 0.6],
          [118, 0.04, 0.5],
          [245, 0.02, 0.35],
        ],
        0.7,
        0,
        0.005,
      )
      t.hiss(0, 0.13, (u) => 1.6 * fall(0.05, 2.5)(u), 520, 0.7, 'low')
      t.hiss(0.04, 0.35, (u) => 0.25 * fall(0.2, 2)(u), 1500, 0.6)
      t.grit(0.02, 0.3, 40, [1400, 5200], [0.001, 0.003], 0.25, (u) => 1 - u)
    },
  },
  // ---- equipment
  zip: {
    n: 3,
    sr: fine,
    secs: 0.75,
    f: (t) => {
      const up = t.r() < 0.5
      for (let s = 0; s < 0.58;) {
        const u = s / 0.58,
          g = 0.3 + 0.7 * Math.sin(Math.PI * u)
        t.grain(0.02 + s, t.rr(2600, 3200) * (up ? 0.8 + u * 0.5 : 1.3 - u * 0.5), 0.0022, 0.4 * g)
        t.grain(0.021 + s, t.rr(5000, 8000), 0.001, 0.3 * g)
        s += 1 / (110 + 210 * Math.sin(Math.PI * Math.min(1, u * 1.15)))
      }
      t.hiss(0, 0.62, (u) => 0.07 * Math.sin(Math.PI * u), 3800, 0.8)
      t.modes(0.62, metal(t, 2900, 0.02), 0.22)
    },
  },
  clip: {
    n: 4,
    sr: fine,
    secs: 0.7,
    f: (t) => {
      const f = t.rr(2300, 2800)
      t.modes(0, metal(t, f * 1.12, 0.035), 0.3)
      t.grain(0, 6500, 0.001, 0.4)
      t.modes(t.rr(0.07, 0.1), metal(t, f, 0.1), 0.62)
      t.modes(t.rr(0.2, 0.26), metal(t, f * 0.94, 0.05), 0.16)
    },
  },
  tap: {
    n: 4,
    sr: fine,
    secs: 0.5,
    f: (t) => {
      t.modes(0, metal(t, t.rr(900, 1250), 0.09), 0.5)
      t.hiss(0, 0.012, 0.4, 3600, 1)
    },
  },
  tug: {
    n: 3,
    sr: wet,
    secs: 0.75,
    f: (t) => {
      t.hiss(0, 0.16, (u) => 0.6 * fall(0.5, 3)(u), sweep(700, 2100), 0.8)
      t.modes(
        0.1,
        [
          [92, 0.05, 1],
          [188, 0.03, 0.6],
        ],
        0.7,
        0,
        0.003,
      )
      t.stick(
        0.12,
        0.45,
        sweep(95, 42),
        0.3,
        [
          [240, 0.012, 0.8],
          [610, 0.01, 0.6],
          [1300, 0.006, 0.4],
        ],
        (u) => 0.26 * (1 - u),
      )
    },
  },
  ignite: {
    n: 2,
    sr: fine,
    secs: 1.9,
    f: (t) => {
      t.hiss(0, 0.13, (u) => 0.5 * env(0.2, 0.3)(u), sweep(2400, 5200), 1)
      t.grit(0, 0.13, 50, [2500, 9000], [0.0005, 0.002], 0.5)
      t.hiss(0.14, 0.4, (u) => 0.9 * fall(0.12, 2)(u), sweep(380, 1400), 0.6)
      t.hiss(
        0.16,
        1.7,
        (u) => 0.28 * env(0.05, 0.5, 1)(u) * (0.75 + 0.25 * Math.sin(u * 83) * Math.sin(u * 31)),
        5600,
        0.5,
      )
      t.grit(0.16, 1.6, 320, [1800, 9000], [0.0005, 0.003], 0.5, (u) => 1 - u * 0.6)
    },
  },
  crack: {
    n: 3,
    sr: fine,
    secs: 0.7,
    f: (t) => {
      t.modes(
        0,
        [
          [1350, 0.009, 1],
          [2900, 0.006, 0.8],
          [5100, 0.003, 0.6],
        ],
        0.9,
      )
      t.hiss(0, 0.02, 0.7, 3300, 0.7)
      t.grit(0.02, 0.1, 22, [3500, 9500], [0.001, 0.006], 0.45, (u) => 1 - u)
      t.grit(0.22, 0.35, 26, [3800, 9800], [0.001, 0.005], 0.16)
    },
  },
  click: {
    n: 3,
    sr: fine,
    secs: 0.16,
    f: (t) => {
      t.modes(
        0,
        [
          [1900, 0.004, 1],
          [4300, 0.002, 0.7],
          [520, 0.006, 0.5],
        ],
        0.6,
      )
      t.modes(
        t.rr(0.03, 0.045),
        [
          [2500, 0.003, 1],
          [5200, 0.002, 0.6],
        ],
        0.4,
      )
    },
  },
  stutter: {
    n: 5,
    sr: fine,
    secs: 0.2,
    f: (t) => {
      for (let i = 0; i < 4 + t.r() * 5; i++)
        t.grain(t.rr(0, 0.12), t.rr(1800, 7500), t.rr(0.0006, 0.002), t.rr(0.3, 1))
      t.modes(
        0,
        [
          [120, 0.03, 0.5],
          [360, 0.02, 0.4],
          [1080, 0.01, 0.3],
        ],
        0.4,
      )
    },
  },
  shutter: {
    n: 1,
    sr: fine,
    secs: 2.6,
    f: (t) => {
      const clack = (at: number, g: number) => {
        t.modes(
          at,
          [
            [720, 0.007, 1],
            [1900, 0.005, 0.7],
            [3700, 0.003, 0.6],
          ],
          g,
        )
        t.hiss(at, 0.014, g * 0.8, 2600, 0.7)
      }
      clack(0, 0.8)
      clack(0.055, 0.6)
      t.hiss(0.02, 0.09, (u) => 0.5 * fall(0.03, 3)(u), 1800, 0.5, 'low') // the bulb
      for (let i = 0; i < 16; i++) t.grain(0.16 + i * 0.017, 2700, 0.002, 0.16)
      // The flash charging again
      const { sr } = t,
        d = t.c[0]
      let p = 0
      for (let i = Math.floor(0.45 * sr); i < t.n; i++) {
        const u = (i / sr - 0.45) / 2.15
        p += (tau * (1900 + 6200 * u ** 0.55)) / sr
        d[i] += Math.sin(p) * 0.035 * Math.min(1, u * 8) * (1 - u) ** 0.7
      }
    },
  },
  brush: {
    n: 4,
    sr: fine,
    secs: 1,
    f: (t) => {
      for (let i = 0; i < 3; i++) {
        const at = i * 0.31 + t.rr(0, 0.03)
        t.hiss(
          at,
          0.26,
          (u) => 0.34 * Math.sin(Math.PI * u) ** 1.2,
          i % 2 ? sweep(3100, 4600) : sweep(4600, 2900),
          0.7,
        )
        t.grit(at, 0.25, 90, [2400, 9000], [0.0004, 0.0016], 0.3, (u) => Math.sin(Math.PI * u))
      }
    },
  },
  rustle: {
    n: 3,
    sr: fine,
    secs: 0.6,
    f: (t) => {
      t.hiss(
        0,
        0.5,
        (u) => 0.3 * Math.sin(Math.PI * u) * (0.5 + 0.5 * Math.sin(u * 37)),
        breeze(1400, 3600, 2),
        0.7,
      )
      t.grit(
        0,
        0.5,
        90,
        [2600, 8600],
        [0.0005, 0.002],
        0.35,
        (u) => Math.sin(Math.PI * u) * (Math.sin(u * 29) > 0 ? 1 : 0.2),
      )
    },
  },
  chalk: {
    n: 3,
    sr: fine,
    secs: 0.6,
    f: (t) => {
      for (let i = 0; i < 3; i++)
        t.stick(
          i * 0.17,
          0.12,
          t.rr(260, 420),
          0.4,
          [
            [2300, 0.003, 0.8],
            [4200, 0.002, 0.6],
            [900, 0.003, 0.5],
          ],
          (u) => 0.3 * Math.sin(Math.PI * u),
        )
    },
  },
  fuse: {
    n: 2,
    sr: fine,
    secs: 1.3,
    f: (t) => {
      t.hiss(0, 1.3, (u) => 0.3 * env(0.1, 0.2, 1)(u) * (0.8 + 0.2 * Math.sin(u * 71)), 5200, 0.5)
      t.grit(0, 1.25, 260, [2000, 9000], [0.0005, 0.003], 0.5)
    },
  },
  pick: {
    n: 5,
    sr: fine,
    secs: 1.3,
    f: (t) => {
      const f = t.rr(1650, 1950)
      rock(t, 0, t.rr(1.1, 1.5), 0.85)
      t.modes(
        0,
        [
          [f, 0.16, 1],
          [f * 1.71, 0.13, 0.8],
          [f * 2.62, 0.09, 0.6],
          [f * 3.83, 0.05, 0.45],
          [f * 5.1, 0.025, 0.3],
        ],
        0.3,
      )
      t.modes(0, [[170, 0.03, 1]], 0.5, 0, 0.002)
      for (let i = 0; i < 9; i++) {
        const at = 0.16 + t.r() ** 1.4 * 0.9
        t.modes(at, stone(t, t.rr(0.16, 0.4)), 0.2 * (1.1 - at))
      }
      t.grit(0.02, 0.3, 50, [2000, 7500], [0.0007, 0.003], 0.35, (u) => 1 - u)
    },
  },
  clink: {
    n: 4,
    sr: fine,
    secs: 0.8,
    f: (t) => {
      const f = t.rr(2050, 2500)
      t.modes(
        0,
        [
          [f, 0.14, 1],
          [f * 1.71, 0.11, 0.8],
          [f * 2.62, 0.07, 0.6],
          [f * 3.83, 0.04, 0.45],
        ],
        0.5,
      )
      t.hiss(0, 0.02, 0.6, 3200, 0.7)
      t.grit(0.02, 0.15, 16, [2400, 8000], [0.0007, 0.002], 0.3)
    },
  },
  gem: {
    n: 3,
    sr: fine,
    secs: 1.8,
    f: (t) => {
      const f = t.rr(1900, 2300)
      for (const [at, k, g] of [
        [0, 1, 1],
        [0.09, 1.34, 0.5],
        [0.21, 0.88, 0.35],
        [0.38, 1.51, 0.2],
      ])
        t.modes(
          at,
          [
            [f * k, 0.3, 1],
            [f * k * 2.83, 0.14, 0.45],
            [f * k * 5.27, 0.05, 0.25],
          ],
          0.36 * g,
        )
      t.grit(0, 0.25, 24, [3500, 9500], [0.001, 0.005], 0.25, (u) => 1 - u)
    },
  },
  // ---- rock
  rocks: {
    n: 4,
    sr: wet,
    secs: 1.9,
    ch: 2,
    f: (t) => {
      for (let i = 0; i < 13; i++) {
        const at = t.r() ** 1.5 * 1.3
        rock(t, at, t.rr(0.4, 2.2), t.rr(0.2, 0.7) * (1.3 - at * 0.6), t.rr(-0.6, 0.6))
      }
      t.grit(0, 1.7, 160, [1200, 5600], [0.001, 0.004], 0.3, (u) => (1 - u) ** 1.6, 0.8)
    },
  },
  pebble: {
    n: 4,
    sr: wet,
    secs: 1.1,
    f: (t) => {
      let at = 0
      for (let gap = t.rr(0.16, 0.26), i = 0; i < 9 && at < 0.95; i++, at += gap, gap *= 0.76)
        t.modes(at, stone(t, t.rr(0.22, 0.34)), 0.5 * 0.8 ** i)
    },
  },
  rumble: {
    n: 1,
    sr: mid,
    secs: 3.6,
    ch: 2,
    f: (t) => {
      t.hiss(
        0,
        3.6,
        (u) => 0.8 * Math.sin(Math.PI * u ** 1.4) ** 2 * (0.7 + 0.3 * Math.sin(u * 55)),
        90,
        0.9,
        'low',
        { wide: true, colour: 0.9 },
      )
      t.hiss(0, 3.6, (u) => 0.5 * Math.sin(Math.PI * u ** 1.4) ** 2, 250, 0.8, 'band', { wide: true })
      t.grit(1, 2.2, 60, [1200, 4200], [0.001, 0.004], 0.16, (u) => 1 - u, 0.9)
    },
  },
  quake: {
    n: 1,
    sr: mid,
    secs: 6.5,
    ch: 2,
    rms: 0.2,
    f: (t) => {
      t.hiss(0, 6.5, (u) => 0.8 * env(0.14, 0.5)(u) * (0.72 + 0.28 * Math.sin(u * 90)), 88, 1, 'low', {
        wide: true,
        colour: 0.9,
      })
      t.hiss(0, 6.5, (u) => 0.75 * env(0.14, 0.5)(u) * (0.6 + 0.4 * Math.sin(u * 141)), 300, 0.7, 'band', {
        wide: true,
      })
      for (let i = 0; i < 44; i++) {
        const at = 0.5 + t.r() * 5.2
        rock(t, at, t.rr(0.6, 3.5), t.rr(0.2, 0.8) * (1.1 - at / 7), t.rr(-0.9, 0.9))
      }
      t.stick(
        0.8,
        4,
        sweep(14, 30),
        0.5,
        [
          [58, 0.05, 1],
          [131, 0.04, 0.6],
          [290, 0.02, 0.3],
        ],
        (u) => 0.4 * Math.sin(Math.PI * u),
      )
    },
  },
  // The way back closing for good: it cracks, it goes, it settles, and then there is only dust.
  collapse: {
    n: 1,
    sr: wet,
    secs: 9.5,
    ch: 2,
    rms: 0.2,
    f: (t) => {
      for (const at of [0, 0.42, 0.7]) {
        t.modes(
          at,
          [
            [210, 0.03, 1],
            [520, 0.02, 0.8],
            [1300, 0.008, 0.6],
          ],
          0.9,
        )
        t.hiss(at, 0.06, (u) => 0.9 * fall(0.02, 3)(u), 2600, 0.5)
      }
      t.hiss(0.5, 7.2, (u) => 0.75 * (u < 0.3 ? (u / 0.3) ** 1.5 : ((1 - u) / 0.7) ** 1.8), 92, 0.9, 'low', {
        wide: true,
        colour: 0.9,
      })
      t.hiss(0.8, 5.5, (u) => 0.9 * env(0.28, 0.66, 2)(u), sweep(900, 380), 0.5, 'band', { wide: true })
      for (let i = 0; i < 85; i++) {
        const u = t.r() ** 1.25,
          near = 1 - Math.abs(u - 0.3)
        rock(t, 0.8 + u * 5.4, t.rr(0.5, 1.2 + near * 4), t.rr(0.3, 1) * near, t.rr(-0.9, 0.9))
      }
      for (const [at, g] of [
        [2.35, 1],
        [3.05, 0.8],
      ]) {
        t.modes(
          at,
          [
            [47, 0.22, 0.8],
            [83, 0.14, 0.7],
            [151, 0.08, 0.6],
          ],
          g,
          0,
          0.006,
        )
        t.hiss(at, 0.7, (u) => g * 1.8 * fall(0.02, 2.6)(u), 620, 0.6, 'low', { wide: true })
      }
      t.grit(2, 6.5, 420, [900, 5200], [0.001, 0.005], 0.34, (u) => (1 - u) ** 2, 0.9)
      t.hiss(3.4, 5.5, (u) => 0.07 * env(0.2, 0.8, 1.5)(u), 3200, 0.5, 'band', { wide: true })
      for (const at of [7.4, 7.9, 8.15, 8.9]) rock(t, at, t.rr(0.3, 0.7), 0.16, t.rr(-0.7, 0.7))
    },
  },
  blast: {
    n: 1,
    sr: wet,
    secs: 4.5,
    ch: 2,
    rms: 0.24,
    f: (t) => {
      t.modes(
        0,
        [
          [46, 0.28, 0.8],
          [84, 0.15, 0.8],
          [151, 0.08, 0.7],
        ],
        0.9,
        0,
        0.002,
      )
      t.hiss(0, 0.9, (u) => 3 * fall(0.005, 3.4)(u), sweep(5600, 300), 0.5, 'low', { wide: true })
      t.hiss(0.05, 3.5, (u) => 0.8 * fall(0.03, 3)(u), 190, 0.8, 'low', { wide: true, colour: 0.9 })
      for (let i = 0; i < 36; i++) {
        const at = 0.35 + t.r() ** 1.5 * 3.2
        rock(t, at, t.rr(0.4, 2.8), t.rr(0.08, 0.35) * (1.2 - at / 4), t.rr(-0.9, 0.9))
      }
      t.grit(0.3, 3.8, 260, [1200, 5600], [0.001, 0.004], 0.22, (u) => (1 - u) ** 2, 0.9)
    },
  },
  bones: {
    n: 3,
    sr: wet,
    secs: 0.9,
    f: (t) => {
      for (let i = 0; i < 9; i++) {
        const at = t.r() ** 1.3 * 0.6,
          f = t.rr(520, 1150)
        t.modes(
          at,
          [
            [f, 0.022, 1],
            [f * 2.4, 0.012, 0.6],
            [f * 4.3, 0.006, 0.35],
          ],
          t.rr(0.2, 0.5),
        )
      }
      t.grit(0.1, 0.6, 26, [1800, 5200], [0.001, 0.003], 0.2, (u) => 1 - u)
    },
  },
  creak: {
    n: 4,
    sr: wet,
    secs: 1.2,
    f: (t) =>
      t.stick(
        0,
        1.05,
        (u) => 28 + 55 * Math.sin(Math.PI * u) + 20 * Math.sin(u * 13),
        0.28,
        [
          [320, 0.016, 0.8],
          [760, 0.012, 0.7],
          [1420, 0.007, 0.45],
          [2600, 0.003, 0.25],
        ],
        (u) => 0.4 * Math.sin(Math.PI * u) ** 0.8,
      ),
  },
  snap: {
    n: 3,
    sr: wet,
    secs: 1.1,
    f: (t) => {
      t.hiss(0, 0.03, 0.9, 2500, 0.6)
      t.modes(
        0,
        [
          [190, 0.05, 1],
          [430, 0.04, 0.8],
          [960, 0.02, 0.6],
          [2200, 0.008, 0.4],
        ],
        0.9,
      )
      t.grit(0.01, 0.28, 46, [1200, 5600], [0.001, 0.005], 0.5, (u) => (1 - u) ** 2)
      for (let i = 0; i < 4; i++)
        t.modes(
          t.rr(0.25, 0.9),
          [
            [t.rr(280, 520), 0.03, 1],
            [t.rr(800, 1300), 0.015, 0.6],
          ],
          0.18,
        )
    },
  },
  // ---- what lives here
  skitter: {
    n: 5,
    sr: wet,
    secs: 0.75,
    f: (t) => {
      for (let s = 0; s < 0.6; s += t.rr(0.018, 0.05))
        t.grain(s, t.rr(2000, 5200), t.rr(0.001, 0.003), t.rr(0.25, 0.8), 0)
    },
  },
  hiss: {
    n: 3,
    sr: wet,
    secs: 1.5,
    f: (t) => {
      t.hiss(0, 1.4, (u) => 0.4 * env(0.16, 0.6)(u) * (0.7 + 0.3 * Math.sin(u * 160)), sweep(2600, 4200), 0.9)
      t.stick(
        0.05,
        1.1,
        sweep(34, 21),
        0.3,
        [
          [420, 0.01, 0.8],
          [1150, 0.007, 0.6],
          [2700, 0.003, 0.4],
        ],
        (u) => 0.28 * env(0.2, 0.5)(u),
      )
    },
  },
  squeal: {
    n: 3,
    sr: wet,
    secs: 1.1,
    f: (t) => {
      t.voice(0, 0.95, {
        f0: (u) => 900 * (1 + 0.5 * Math.sin(u * 7) - 0.5 * u),
        breath: 0.35,
        rough: 0.35,
        gain: fall(0.06, 1.6),
        shape: (u) => [1300 - u * 300, 2600, 4300, 6200],
      })
      t.hiss(0, 0.8, (u) => 0.16 * fall(0.05, 1.5)(u), sweep(5200, 2400), 1.4)
    },
  },
  bats: {
    n: 1,
    sr: wet,
    secs: 2.6,
    ch: 2,
    f: (t) => {
      for (let b = 0; b < 16; b++) {
        const at = t.r() * 1.3,
          rate = t.rr(11, 15),
          side = t.rr(-1, 1)
        for (let i = 0; i < 12; i++)
          t.hiss(
            at + i / rate,
            0.045,
            (u) => 0.16 * Math.sin(Math.PI * u) * Math.sin((Math.PI * (i + 1)) / 13),
            t.rr(700, 1300),
            0.8,
            'band',
            { pan: Math.max(-1, Math.min(1, side * (1 - i / 7))) },
          )
      }
      for (let i = 0; i < 30; i++) {
        const f = t.rr(7000, 11000)
        for (let k = 0; k < 7; k++)
          t.grain(t.r() * 0.001 + i * 0.075 + k * 0.0016, f * (1.3 - k * 0.1), 0.0012, 0.1, t.rr(-0.8, 0.8))
      }
    },
  },
  // ---- far away, and not always rock
  howl: {
    n: 2,
    sr: dark,
    secs: 10,
    rms: 0.15,
    f: (t, i) => {
      const f = i ? 196 : 262,
        w = breeze(0.86, 1.22, 2, t.r()),
        g: Fn = (u) => Math.sin(Math.PI * u) ** 1.6 * (0.55 + 0.45 * Math.sin(u * 19 + i))
      for (const [k, q, l] of [
        [1, 46, 1],
        [2.02, 38, 0.3],
        [2.98, 30, 0.14],
      ])
        t.hiss(
          0,
          10,
          (u) => l * 2.4 * g(u),
          (u) => f * k * w(u),
          q,
        )
      t.hiss(
        0,
        10,
        (u) => 0.2 * g(u),
        (u) => 420 * w(u),
        1.4,
      )
    },
  },
  groan: {
    n: 3,
    sr: dark,
    secs: 6.5,
    f: (t, i) => {
      const k = [1.3, 1.05, 1.6][i % 3]
      t.stick(
        0.2,
        5.6,
        (u) => (13 + 26 * Math.sin(Math.PI * u ** 1.3) + 7 * Math.sin(u * 17)) * k,
        0.16,
        [
          [66 * k, 0.06, 0.6],
          [143 * k, 0.05, 1],
          [251 * k, 0.035, 0.8],
          [465 * k, 0.018, 0.5],
        ],
        (u) => 0.5 * Math.sin(Math.PI * u) ** 1.5,
      )
      t.hiss(0, 6.4, (u) => 0.25 * Math.sin(Math.PI * u) ** 2, 80, 1, 'low', { colour: 0.9 })
      t.far(1100)
    },
  },
  // Stones going down a shaft, each bounce later and duller than the last, until the water.
  tumble: {
    n: 2,
    sr: wet,
    secs: 7.5,
    f: (t) => {
      let at = 0,
        gap = 0.3
      const hits: [number, number, number][] = []
      for (let i = 0; i < 11 && at < 5; i++) {
        hits.push([at, t.rr(0.7, 1.6), 0.85 ** i * t.rr(0.6, 1)])
        if (t.r() < 0.6) hits.push([at + t.rr(0.05, 0.16), t.rr(0.3, 0.8), 0.5 * 0.85 ** i])
        at += gap
        gap *= t.rr(1, 1.34)
      }
      for (const [s, size, g] of hits) rock(t, s, size, g)
      t.far(2100, 1)
      const end = Math.min(5.9, at + 0.5)
      t.modes(end, [[70, 0.1, 1]], 0.4, 0, 0.01)
      for (let i = 0; i < 60; i++) t.bubble(end + t.r() ** 2 * 1, t.radius(2.5, 16, 1.6), 0.2, 0.08)
      t.hiss(end, 0.7, (u) => 0.14 * fall(0.05, 2)(u), sweep(1300, 420), 0.6)
    },
  },
  // Two or three people talking in another chamber. There are no words in it.
  murmur: {
    n: 2,
    sr: dark,
    secs: 9,
    f: (t) => {
      const names = Object.keys(vowels)
      for (const [p, scale] of [
        [112, 0.95],
        [176, 1.12],
        [98, 0.88],
      ]) {
        let at = t.rr(0, 1.6)
        while (at < 7.8) {
          const words = 2 + Math.floor(t.r() * 6)
          for (let i = 0; i < words && at < 8.3; i++) {
            const d = t.rr(0.11, 0.26),
              a = names[Math.floor(t.r() * 6)],
              b = names[Math.floor(t.r() * 6)],
              f = p * t.rr(0.9, 1.15) * (1 - (i / words) * 0.16)
            t.voice(at, d, {
              f0: sweep(f, f * t.rr(0.9, 1.08)),
              breath: t.rr(0.25, 0.75),
              gain: (u) => t0(u) * Math.sin(Math.PI * Math.min(1, at / 1.5) * 0.5),
              shape: glide(
                [
                  [0, a],
                  [1, b],
                ],
                scale,
              ),
            })
            at += d * t.rr(0.9, 1.2)
          }
          at += t.rr(0.4, 1.8)
        }
      }
      t.far(900)
    },
  },
  // Something very large, asleep or not.
  beast: {
    n: 2,
    sr: dark,
    secs: 11,
    f: (t, i) => {
      const breathe = (at: number, d: number, f: [number, number], g: number, flutter: number) => {
        t.hiss(
          at,
          d,
          (u) => g * Math.sin(Math.PI * u ** 0.85) ** 1.5 * (1 - flutter * 0.5 * (1 + Math.sin(u * d * 105))),
          sweep(...f),
          1.1,
        )
        t.hiss(at, d, (u) => g * 0.28 * Math.sin(Math.PI * u) ** 2, 95, 1.1, 'low', { colour: 0.9 })
      }
      breathe(0.1, 3.2, [210, 520], 0.8, 0.15)
      breathe(4, 4.6, [430, 170], 1.1, 0.5)
      if (i)
        t.stick(
          4.3,
          3.4,
          sweep(21, 12),
          0.25,
          [
            [88, 0.03, 1],
            [190, 0.02, 0.5],
            [420, 0.01, 0.25],
          ],
          (u) => 0.3 * Math.sin(Math.PI * u),
        )
      t.far(1100, 1)
    },
  },
  chitter: {
    n: 1,
    sr: wet,
    secs: 9,
    f: (t) => {
      for (let s = 0.2; s < 8.4;) {
        const n = 5 + Math.floor(t.r() * 16),
          f = t.rr(1900, 3600),
          gap = t.rr(0.018, 0.034)
        for (let i = 0; i < n; i++) {
          const at = s + i * gap * t.rr(0.92, 1.08)
          t.modes(
            at,
            [
              [f * (1 + i * 0.008), 0.005, 1],
              [f * 1.9, 0.003, 0.5],
            ],
            0.5 * Math.sin((Math.PI * (i + 1)) / (n + 1)),
          )
          t.grain(at, f * 1.4, 0.0015, 0.16)
        }
        s += n * gap + t.rr(0.1, 0.9)
      }
    },
  },
  knock: {
    n: 2,
    sr: dark,
    secs: 2.4,
    f: (t, i) => {
      for (const at of [0, 0.62, i ? 1.24 : 1.5]) {
        t.modes(
          at,
          [
            [104, 0.045, 0.6],
            [233, 0.035, 0.9],
            [471, 0.025, 0.7],
            [930, 0.01, 0.4],
          ],
          0.9,
          0,
          0.002,
        )
        t.hiss(at, 0.03, 0.4, 900, 0.7, 'low')
      }
    },
  },
  moan: {
    n: 2,
    sr: mid,
    secs: 8,
    rms: 0.14,
    f: (t, i) => {
      // A hoist cable under load. High partials arrive first, which is what gives steel its voice.
      const f = i ? 54 : 47
      t.stick(
        0.3,
        6.6,
        (u) => 5 + 7 * Math.sin(Math.PI * u) + 3 * Math.sin(u * 23),
        0.4,
        [1, 2.01, 3.04, 4.1, 5.2, 6.35, 9.1].map(
          (k, n) => [f * k, 0.5 / (1 + n * 0.25), [0.35, 0.8, 1, 0.8, 0.6, 0.4, 0.3][n]] as Mode,
        ),
        (u) => 0.18 * Math.sin(Math.PI * u) ** 1.2,
      )
      for (let k = 0; k < 4; k++) chirp(t, 0.5 + t.r() * 5.5, t.rr(2200, 3800), t.rr(160, 260), 0.35, 0.12)
      t.far(1700, 1)
    },
  },
  // Lake ice: a crack runs, and the high notes outrun the low ones.
  song: {
    n: 3,
    sr: mid,
    secs: 4.5,
    rms: 0.14,
    f: (t) => {
      const n = 2 + Math.floor(t.r() * 3)
      for (let i = 0; i < n; i++) {
        const at = i * t.rr(0.3, 0.8)
        chirp(t, at, t.rr(4200, 6800), t.rr(110, 230), t.rr(0.5, 1.1), 0.5 / (i + 1))
        t.grain(at, 5200, 0.002, 0.3 / (i + 1))
      }
      t.modes(
        0,
        [
          [93, 0.3, 1],
          [168, 0.2, 0.7],
        ],
        0.08,
        0,
        0.02,
      )
    },
  },
  split: {
    n: 3,
    sr: wet,
    secs: 1.4,
    f: (t) => {
      for (let i = 0; i < 7; i++)
        t.grain(t.r() ** 2 * 0.7, t.rr(1600, 6500), t.rr(0.002, 0.006), t.rr(0.3, 1))
      t.modes(
        0,
        [
          [140, 0.06, 1],
          [390, 0.03, 0.6],
          [1250, 0.012, 0.5],
        ],
        0.7,
      )
      chirp(t, 0.01, 3600, 240, 0.35, 0.2)
    },
  },
} satisfies Record<string, Def>
const t0: Fn = (u) => Math.sin(Math.PI * u) ** 0.7
// A falling dispersive note.
function chirp(t: Tape, at: number, hi: number, lo: number, secs: number, gain: number) {
  const d = t.c[0],
    i0 = Math.floor(at * t.sr),
    n = Math.floor(secs * 1.8 * t.sr)
  let p = 0
  for (let i = 0; i < n && i0 + i < t.n; i++) {
    const s = i / t.sr
    p += (tau * (lo + (hi - lo) / (1 + (s / secs) * 26) ** 1.25)) / t.sr
    d[i0 + i] +=
      gain * Math.min(1, s * 900) * Math.exp((-s / secs) * 3.4) * (Math.sin(p) + 0.25 * Math.sin(p * 2.01))
  }
}
export type Sample = keyof typeof bank
// Water, steps and the rock come first. The stranger things can wait a few seconds.
export const names = Object.keys(bank) as Sample[]
export function render(name: Sample, i: number) {
  const d: Def = bank[name],
    t = new Tape(d.sr, d.secs, d.ch ?? 1, names.indexOf(name) * 31 + i + 1, d.loop)
  d.f(t, i)
  t.finish(d.rms)
  return { sr: d.sr, data: t.c }
}

// ---------------------------------------------------------------- the two spaces everything is heard in
export function space(sr: number, big: boolean) {
  const t = new Tape(sr, big ? 6.9 : 0.62, 2, big ? 77 : 78)
  for (const [k, d] of t.c.entries()) {
    let a = 0,
      b = 0,
      c = 0
    const pre = Math.floor(sr * (big ? 0.034 : 0.002))
    for (let i = pre; i < t.n; i++) {
      const s = (i - pre) / sr,
        x = t.r() * 2 - 1
      a += (x - a) * 0.032
      b += (x - b) * 0.24
      c += (x - c) * 0.03
      // Lows hang on, mids go sooner, and the air eats the rest.
      d[i] = big
        ? (a * 2.6 * Math.exp(-s * 1.02) +
            (b - c) * 0.75 * Math.exp(-s * 1.75) +
            (x - b) * 0.3 * Math.exp(-s * 6)) *
          Math.min(1, s * 14 + 0.25)
        : a * 2.2 * Math.exp(-s * 10) + (b - c) * 0.9 * Math.exp(-s * 13) + (x - b) * 0.25 * Math.exp(-s * 26)
    }
    if (big) {
      // Separate walls, a long way off. Each comes back darker than the one before.
      for (const [at, g, side, hz] of [
        [0.19, 1, 0, 2600],
        [0.41, 0.8, 1, 1700],
        [0.77, 0.62, 0, 1100],
        [1.32, 0.42, 1, 760],
        [2.1, 0.24, 0, 560],
      ]) {
        const i0 = Math.floor((at + (k === side ? 0 : 0.0007)) * sr),
          e = 1 - Math.exp((-tau * hz) / sr),
          g2 = g * (k === side ? 1 : 0.38)
        let y = 0,
          z = 0
        for (let i = 0; i < sr * 0.05; i++) {
          const x = t.r() < 0.05 ? (t.r() * 2 - 1) * 7 : 0
          y += (x - y) * e
          z += (y - z) * e
          d[i0 + i] += z * g2 * Math.exp((-i / sr) * 70) * (2600 / hz) ** 0.5
        }
      }
    } else
      for (let i = 0; i < 26; i++)
        d[pre + Math.floor(t.r() ** 1.7 * 0.05 * sr)] += (t.r() * 2 - 1) * 1.1 * (1 - i / 30)
    const end = Math.floor(sr * 0.05)
    for (let i = 0; i < end; i++) d[t.n - 1 - i] *= i / end
  }
  return t.c
}
