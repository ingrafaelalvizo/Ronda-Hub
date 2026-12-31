// Seeded randomness. Every challenge and persona can be rebuilt from its seed.
export class Dice {
  private s: number
  constructor(seed: number) {
    this.s = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0
    this.next()
    this.next()
  }
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  // Whole number from a to b, both included.
  int(a: number, b: number) {
    return a + Math.floor(this.next() * (b - a + 1))
  }
  chance(p: number) {
    return this.next() < p
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)]
  }
  shuffle<T>(list: readonly T[]): T[] {
    const out = [...list]
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(0, i)
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }
  some<T>(list: readonly T[], n: number) {
    return this.shuffle(list).slice(0, n)
  }
  // Bell curve around 0 with a standard deviation of about 1.
  bell() {
    return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(6.28318 * this.next())
  }
}
