// Sparks, puffs, floating numbers and every sound the factory makes.
import { type PixelView, ramp } from '../common/pixel'
import { T, ramps } from './art'
import { K, colour, def, isBox } from './parts'
import type { Desk, Fx, Snap } from './desk'

const { gold, red, mint, pink, paper } = ramp
type Float = { text: string; x: number; y: number; at: number; color: string }
const now = () => performance.now() / 1000
// Beat offset at which each event is seen: a press lands late in its beat, a push early.
const moment: Record<string, number> = {
  stamp: 0.4,
  ship: 0.15,
  push: 0.75,
  bin: 0.2,
  jam: 0.1,
  paint: 0.05,
  wrap: 0.05,
}
export class Effects {
  private queue: { e: [string, number, number]; b: number }[] = []
  private pops: Float[] = []
  private pushed = new Map<number, number>()
  private rang = -9
  private flow = 0
  private chain = 0
  private seenPlaced = 0
  private night = false
  constructor(
    private desk: Desk,
    private v: PixelView,
  ) {
    desk.onEvent = (e, b) => this.queue.length < 200 && this.queue.push({ e, b })
    desk.onFx = (e) => this.fx(e)
    v.audio.music(desk.mode === 'rush' || desk.mode === 'vs' ? 'factory' : 'cozy', 0.8)
  }
  clear() {
    this.queue = []
    this.pops = []
  }
  pressed = (c: number) => now() - (this.pushed.get(c) ?? -9) < 0.35
  ringing = (t: number) => t - this.rang < 0.9
  private at(c: number) {
    const w = this.desk.plan.w
    return [(c % w) * T + 10, Math.floor(c / w) * T + 8] as const
  }
  private pan(x: number) {
    return Math.max(-0.7, Math.min(0.7, ((x - this.v.cam.x) / this.v.w) * 1.6))
  }
  float(text: string, x: number, y: number, color: string = paper[5]) {
    if (this.pops.length < 24) this.pops.push({ text, x, y, at: now(), color })
  }
  // A clean bell tone, so buzzers can play tunes. The shared recipes add random detune.
  private note(n: number, pan: number) {
    const { audio, props } = this.v,
      c = audio.ctx
    if (!c || c.state !== 'running' || !props.volume) return
    const semi = [0, 2, 4, 5, 7, 9, 11][n % 7] + Math.floor(n / 7) * 12,
      f = 261.63 * 2 ** (semi / 12),
      t = c.currentTime,
      g = c.createGain(),
      p = c.createStereoPanner()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.13 * props.volume, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75)
    p.pan.value = pan
    g.connect(p).connect(c.destination)
    for (const [ratio, level] of [
      [1, 1],
      [2, 0.35],
      [3.01, 0.12],
    ]) {
      const o = c.createOscillator(),
        k = c.createGain()
      o.type = ratio === 1 ? 'triangle' : 'sine'
      o.frequency.value = f * ratio
      k.gain.value = level
      o.connect(k).connect(g)
      o.start(t)
      o.stop(t + 0.8)
    }
  }
  private play([n, c, k]: [string, number, number]) {
    const { v } = this,
      [x, y] = this.at(c),
      a = v.audio,
      pan = this.pan(x),
      r = isBox(k) ? ramps[0] : (ramps[colour(k)] ?? ramps[0])
    switch (n) {
      case 'stamp':
        a.play('thud', { gain: 0.5, rate: 1.7, pan })
        a.play('relay', { gain: 0.7, pan })
        v.burst(x, y + 6, { n: 7, colors: [paper[5], gold[4], gold[2]], speed: 42, life: 0.3, spread: 6.28 })
        break
      case 'paint':
        a.play('bubble', { gain: 0.45, pan })
        v.burst(x, y + 2, {
          n: 9,
          colors: [r[5], r[4], r[3]],
          speed: 34,
          up: 40,
          gravity: 160,
          life: 0.5,
          size: 2,
        })
        break
      case 'wrap':
        a.play('paper', { gain: 0.8, pan })
        v.burst(x, y, {
          n: 8,
          colors: [pink[5], pink[4], pink[2]],
          speed: 30,
          up: 40,
          gravity: 90,
          life: 0.7,
        })
        break
      case 'box':
        a.play('wood', { gain: 0.8, pan })
        v.burst(x, y + 5, { n: 7, colors: ['#dfb57c', '#96643f'], speed: 34, life: 0.35 })
        break
      case 'ship': {
        this.chain = Math.min(12, this.chain + 1)
        a.play('pop', { rate: 0.9 + this.chain * 0.05, gain: 0.8, pan })
        a.play('coin', { rate: 0.8 + this.chain * 0.03, gain: 0.5, pan, gap: 0.09 })
        v.burst(x, y, {
          n: 10,
          colors: [gold[5], gold[4], mint[4]],
          speed: 50,
          up: 50,
          gravity: 150,
          life: 0.6,
          glow: true,
        })
        break
      }
      case 'bin':
        a.play('clank', { gain: 0.35, rate: 0.7, pan })
        v.burst(x, y - 4, { n: 8, colors: [r[4], r[3], r[2]], speed: 30, up: 70, gravity: 220, life: 0.6 })
        break
      case 'push':
        a.play('servo', { gain: 1.2, rate: 1.3, pan })
        a.play('bump', { gain: 0.45, pan })
        break
      case 'jam':
        a.play('clank', { pan })
        a.play('powerdown', { gain: 0.5, pan })
        v.burst(x, y - 6, {
          n: 16,
          colors: ['#dbe867', '#7a7a55', '#37304a'],
          speed: 46,
          up: 60,
          gravity: 180,
          life: 0.8,
          size: 2,
        })
        v.shake(0.18)
        break
      case 'buzz':
        this.note(k, pan)
        v.burst(x, y - 12, { n: 5, colors: [gold[5], gold[3]], speed: 26, life: 0.4, glow: true })
        break
      case 'door':
        a.play('relay', { pan })
        break
      case 'grump':
        a.play('error', { pan })
        this.float('hmpf!', x, y - 18, red[4])
        break
      case 'new':
        a.play('plop', { gain: 0.25, pan, gap: 0.1 })
    }
  }
  private fx({ n, c, k, who }: Fx) {
    const { v, desk } = this,
      a = v.audio,
      [x, y] = this.at(c),
      pan = this.pan(x),
      m = who ? desk.mates.get(who) : undefined
    const act = (pose: string, s: number) => {
      if (m) {
        m.pose = pose
        m.until = now() + s
        m.still = 0
      }
    }
    switch (n) {
      case 'grab':
        a.play('pick', { pan })
        v.burst(x, y, { n: 5, colors: ['#ffffff', '#dccdb0'], speed: 24, life: 0.3 })
        break
      case 'land':
      case 'bounce':
        a.play(n === 'land' ? 'place' : 'bump', { pan })
        v.burst(x, y + 6, { n: 7, colors: ['#dccdb0', '#8a7674'], speed: 34, life: 0.35 })
        break
      case 'catch':
        a.play('pop', { rate: 1.3, pan })
        this.float('nice!', x, y - 34, mint[4])
        break
      case 'kick':
        act('kick', 0.4)
        a.play('hammer', { pan })
        v.shake(0.12)
        v.burst(x, y, { n: 9, colors: [gold[5], gold[3], red[3]], speed: 60, life: 0.35, glow: true })
        break
      case 'fixed':
        act('kick', 0.5)
        a.play('hammer', { rate: 0.8, pan })
        a.play('powerup', { gain: 0.8, pan })
        v.shake(0.2)
        v.burst(x, y - 4, {
          n: 18,
          colors: [mint[5], mint[4], mint[2]],
          speed: 60,
          up: 40,
          gravity: 120,
          life: 0.6,
          glow: true,
        })
        this.float('fixed!', x, y - 24, mint[4])
        break
      case 'pet':
        a.play('bubble', { rate: 0.6, pan })
        act('wave', 1)
        v.burst(desk.pet.x * T, desk.pet.y * T - 24, {
          n: 6,
          colors: [pink[4], red[3]],
          speed: 16,
          up: 30,
          life: 1,
          size: 2,
        })
        this.float('purr', x, y - 34, pink[4])
        break
      case 'pull':
        this.pushed.set(c, now())
        act('build', 0.35)
        a.play('toggle', { rate: k ? 1 : 0.8, pan })
        break
      case 'tap':
        a.play('tap', { pan })
        break
      case 'shrug':
        act('wave', 0.4)
        break
      case 'bell':
        this.rang = now()
        a.play('bell')
        for (const q of desk.mates.values()) {
          q.pose = q.id === who ? 'cheer' : 'wave'
          q.until = now() + 0.9
        }
        break
      case 'emote':
        if (m) {
          m.emote = k
          m.emoteAt = now()
          m.still = 0
          if (k === 0) act('wave', 1.4)
          if (k === 1 || k === 2) act('cheer', 1.2)
        }
        a.play('pop', { rate: 0.8 + k * 0.12, gain: 0.7 })
        break
      case 'start':
        a.play('power')
        a.play('go', { gain: 0.6 })
        break
      case 'reset':
        a.play('rewind', { gain: 0.6 })
        this.chain = 0
        break
      case 'win':
      case 'over':
        a.play('success')
        a.play('cheer', { gain: 0.5 })
        for (const q of desk.mates.values()) {
          q.pose = 'cheer'
          q.until = now() + 4
        }
        for (let i = 0; i < 9; i++) {
          const fx = v.view.x + Math.random() * v.w
          v.burst(fx, v.view.y + 20, {
            n: 14,
            colors: [gold[4], pink[4], mint[4], '#86c0f7'],
            speed: 60,
            up: 20,
            gravity: 40,
            life: 2.4,
            size: 2,
            drag: 0.6,
          })
        }
        break
      case 'honk':
        a.play('beep', { rate: 0.5, gain: 0.6, pan })
        a.play('beep', { rate: 0.63, gain: 0.5, pan, gap: 0 })
        break
      case 'sent':
        a.play('cash', { pan })
        this.float(desk.mode === 'rush' ? '+' + k : 'sent!', x - 6, y - 22, gold[4])
        v.burst(x, y, {
          n: 26,
          colors: [gold[5], gold[4], mint[4]],
          speed: 80,
          up: 70,
          gravity: 160,
          life: 0.9,
          glow: true,
        })
        break
      case 'miss':
        a.play('fail', { pan })
        v.shake(0.35)
        this.float('too late', x - 10, y - 22, red[4])
        break
      case 'break':
        a.play('alarm', { gain: 0.7, pan })
        a.play('clank', { pan })
        v.burst(x, y - 4, { n: 20, colors: ['#ffffff', gold[4], red[3]], speed: 80, life: 0.5, glow: true })
        break
      case 'meow':
        a.play('jump', { rate: 1.7, pan })
        this.float('meow', x, y - 34, pink[4])
        break
      case 'trick':
        a.play('laser', { rate: 0.6 })
        break
      case 'rest':
      case 'upgrade':
        a.play('powerup')
        break
      case 'saved':
        a.play('success', { gain: 0.6 })
    }
  }
  frame(dt: number, t: number, a: Snap, b: Snap, night: number, rain: number) {
    const { desk, v } = this
    this.queue = this.queue.filter((q) => {
      if (q.b - (moment[q.e[0]] ?? 0) > desk.head) return true
      if (q.b > desk.head - 4) this.play(q.e)
      return false
    })
    this.chain = Math.max(0, this.chain - dt * 0.35)
    for (const p of desk.placed) {
      if (p.at <= this.seenPlaced) continue
      const [x, y] = this.at(p.c)
      v.burst(x, y + 8, { n: 6, colors: ['#c9b6b0', '#8a7674', '#6d5a68'], speed: 38, life: 0.32, area: 6 })
    }
    for (const p of desk.gone) {
      if (p.at <= this.seenPlaced) continue
      const [x, y] = this.at(p.c)
      v.burst(x, y, {
        n: 8,
        colors: ['#ffffff', '#b9a693', '#6d5a68'],
        speed: 44,
        up: 30,
        gravity: 130,
        life: 0.4,
      })
    }
    this.seenPlaced = now()
    // Working machines breathe steam and sparks, broken ones smoke.
    let busy = 0
    for (const [c, [jam, wait]] of a.st) {
      const [x, y] = this.at(c)
      if (jam && jam < 3 && Math.random() < dt * 9)
        v.burst(x, y - 14, {
          n: 1,
          colors: ['#8d8798', '#5a5468', '#3a3448'],
          speed: 8,
          up: 26,
          life: 0.9,
          size: 4,
        })
      if (jam === 2 && Math.random() < dt * 6)
        v.burst(x, y - 6, {
          n: 4,
          colors: ['#ffffff', gold[4], red[3]],
          speed: 55,
          up: 30,
          gravity: 200,
          life: 0.4,
          glow: true,
        })
      if (!wait) continue
      busy++
      const kind = desk.plan.cells[c]?.k
      if (kind === K.wrapper && Math.random() < dt * 7)
        v.burst(x, y - 18, {
          n: 1,
          colors: ['#ffffff', '#d5e2e1', '#9fb3bf'],
          speed: 7,
          up: 24,
          life: 0.8,
          size: 3,
        })
    }
    let moving = 0
    for (const [id, q] of b.items) if (q.at === 0 && a.items.get(id) && a.items.get(id)!.c !== q.c) moving++
    const live = desk.s.paused ? 0 : Math.min(1, moving / 14)
    this.flow += (live - this.flow) * Math.min(1, dt * 1.6)
    const audio = v.audio
    audio.loop('belts', 'conveyor', {
      gain: this.flow * 0.11,
      freq: 62 + this.flow * 26 + (desk.s.speed - 1) * 12,
    })
    audio.loop('works', 'hum', { gain: Math.min(0.09, busy * 0.03), freq: 92 })
    audio.loop('rain', 'rain', { gain: rain * 0.07 })
    audio.intensity =
      desk.mode === 'rush' || desk.mode === 'vs' ? 0.3 + this.flow * 0.65 : 0.12 + this.flow * 0.6
    if (night > 0.5 !== this.night) this.night = night > 0.5
    if (this.night && Math.random() < dt * 0.6) {
      const x = v.view.x + Math.random() * v.w
      v.burst(x, v.view.y + v.h * 0.4, {
        n: 1,
        colors: ['#fff3a8', '#eda33c'],
        speed: 6,
        life: 2,
        drag: 0.2,
        glow: true,
      })
    }
    // Idle machines blink a standby light.
    if (Math.floor(t * 0.8) % 2 === 0)
      desk.plan.cells.forEach((p, c) => {
        if (!p || def(p.k).cat !== 'make') return
        const [x, y] = this.at(c)
        v.glow.fillStyle = a.st.get(c)?.[1] ? gold[4] : '#4fbf8a'
        v.glow.fillRect(x + 6, y - 15, 1, 1)
      })
  }
  floats(t: number, label: (text: string, x: number, y: number, color: string, alpha?: number) => void) {
    this.pops = this.pops.filter((p) => t - p.at < 1.3)
    for (const p of this.pops) {
      const f = (t - p.at) / 1.3
      label(p.text, p.x, p.y - 16 * (1 - (1 - f) ** 3), p.color, f > 0.7 ? (1 - f) / 0.3 : 1)
    }
  }
}
