// Norbert's voice. Vowel formants over a buzzy source, pitched by his size. No words, plenty of feeling.
import type { World } from '../common/stage'

const vowels = { a: [850, 1300], e: [520, 1900], i: [320, 2400], o: [480, 860], u: [340, 780] } as const
type Vowel = keyof typeof vowels
type Syllable = { v: Vowel; f: number; to?: number; t: number; gap?: number; g?: number; shake?: number }
export class Voice {
  private until = 0
  private out?: GainNode
  pitch = 1
  constructor(private w: World) {}
  // Returns how long the mouth should move.
  private sing(list: Syllable[], level = 1, force = false) {
    const c = this.w.ctx
    if (!c || c.state !== 'running' || !this.w.props.volume) return list.reduce((n, s) => n + s.t, 0)
    if (!force && c.currentTime < this.until) return 0
    if (!this.out) {
      this.out = c.createGain()
      this.out.connect(c.destination)
    }
    this.out.gain.value = this.w.props.volume * 0.5
    let t = c.currentTime + 0.01
    const start = t
    for (const s of list) {
      const o = c.createOscillator(),
        g = c.createGain(),
        f0 = s.f * this.pitch
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(f0 * 0.82, t)
      o.frequency.exponentialRampToValueAtTime(f0, t + s.t * 0.18)
      o.frequency.exponentialRampToValueAtTime((s.to ?? s.f * 0.8) * this.pitch, t + s.t)
      if (s.shake) {
        const l = c.createOscillator(),
          d = c.createGain()
        l.frequency.value = 13
        d.gain.value = f0 * s.shake
        l.connect(d).connect(o.frequency)
        l.start(t)
        l.stop(t + s.t)
      }
      const amp = 0.34 * level * (s.g ?? 1)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(amp, t + Math.min(0.03, s.t * 0.3))
      g.gain.setValueAtTime(amp, t + s.t * 0.55)
      g.gain.linearRampToValueAtTime(0, t + s.t)
      vowels[s.v].forEach((f, i) => {
        const b = c.createBiquadFilter(),
          k = c.createGain()
        b.type = 'bandpass'
        b.frequency.value = f * (0.75 + this.pitch * 0.3)
        b.Q.value = 5 + i * 3
        k.gain.value = i ? 0.75 : 1.5
        o.connect(b).connect(k).connect(g)
      })
      g.connect(this.out)
      o.start(t)
      o.stop(t + s.t + 0.02)
      t += s.t + (s.gap ?? 0.012)
    }
    this.until = t
    return t - start
  }
  // Gibberish with the rhythm of the sentence.
  say(text: string) {
    const list: Syllable[] = [],
      loud = /!/.test(text) || text === text.toUpperCase(),
      base = loud ? 430 : 330
    const found = [...text.toLowerCase().matchAll(/[aeiouy]+/g)].slice(0, 11)
    found.forEach((m, i) => {
      const v = (m[0][0] === 'y' ? 'i' : m[0][0]) as Vowel,
        last = i === found.length - 1,
        f = base * (1 + Math.sin(i * 2.3 + text.length) * 0.16 + (last && text.includes('?') ? 0.3 : 0))
      list.push({
        v,
        f,
        to: f * (last ? (text.includes('?') ? 1.35 : 0.72) : 0.95),
        t: 0.075 + (last ? 0.07 : 0),
        gap: 0.025,
      })
    })
    return this.sing(list, loud ? 0.9 : 0.62)
  }
  yelp(power = 0.5) {
    const f = 480 + power * 260
    return this.sing(
      [{ v: power > 0.6 ? 'a' : 'o', f, to: f * 0.5, t: 0.13 + power * 0.2, g: 0.7 + power * 0.5 }],
      1,
    )
  }
  scream() {
    return this.sing([{ v: 'a', f: 780, to: 520, t: 0.85, shake: 0.07, g: 1.1 }], 1, true)
  }
  buzz() {
    return this.sing([{ v: 'e', f: 620, to: 560, t: 0.3, shake: 0.24 }])
  }
  giggle() {
    return this.sing(
      [0, 1, 2, 3].map((i) => ({
        v: i % 2 ? 'e' : ('i' as Vowel),
        f: 620 - i * 35,
        to: 500,
        t: 0.075,
        gap: 0.04,
      })),
      0.75,
    )
  }
  snore() {
    return this.sing([{ v: 'u', f: 120, to: 95, t: 0.7, shake: 0.2, g: 0.5 }], 0.6)
  }
}
