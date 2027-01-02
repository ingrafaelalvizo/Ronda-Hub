// Everything you hear without seeing it: drips, draughts, the rock itself, and your own body.
import type * as T from 'three'
import type { World } from '../common/stage'
import type { Sfx } from '../common/audio'
import { clamp } from '../common/net'
import type { Cave, Link, Room } from './cave'
import type { Biome } from './data'
import type { View } from './sim'
import type { Body } from './walk'

type Here = {
  v: View; body: Body; focus: T.Vector3; under: boolean; lit: boolean; biome: Biome; room?: Room; link?: Link; shaking: number
  water: { fall: number; stream: number }; choke: number; weak: number; dead: boolean
}
export class Ears {
  private drip = 2
  private odd = 22
  private breath = 0
  private heart = 0
  private playing = false
  private size = 0.5
  constructor(
    private w: World,
    private cave: Cave,
  ) {}
  update(h: Here, dt: number, t: number) {
    const { audio } = this.w
    if (!this.playing && audio.ctx) {
      this.playing = true
      audio.music('cavern', 0.95)
    }
    const depth = Math.max(0, -h.focus.y),
      alone = h.v.a!.filter((o) => o.st === 'up').length === 0 && h.v.a!.length > 0
    // The echo grows with the space around you.
    const wide = h.room ? clamp((h.room.rx - 3) / 15, 0.15, 1) : h.link?.kind === 'crawl' ? 0.06 : 0.3
    this.size += (wide - this.size) * Math.min(1, dt * 1.5)
    audio.hall = h.under ? 0.1 : 0.12 + this.size * 0.8
    const threat = (h.v.mobs as unknown as [number, string, number, number, number, number, ...unknown[]][]).reduce((k, m) => {
      const mood = m[12] as string
      if (m[1] === 'cricket' || m[1] === 'olm' || mood === 'dead' || mood === 'lurk') return k
      return Math.max(k, 1 - Math.hypot(m[3] - h.focus.x, m[4] - h.focus.y, m[5] - h.focus.z) / 26)
    }, 0)
    audio.intensity = clamp(0.1 + depth / 480 + threat * 0.75 + h.weak * 0.3 + (alone ? 0.25 : 0) + (h.lit ? 0 : 0.2) + (h.v.swarms!.length ? 0.35 : 0), 0, 1)

    const quiet = h.under ? 0.25 : 1
    audio.loop('air', 'wind', { gain: (0.018 + this.size * 0.05 + (h.biome === 'ice' ? 0.05 : 0)) * quiet * (0.75 + Math.sin(t * 0.31) * 0.25), tone: h.biome === 'ice' ? 1.5 : 0.7 })
    audio.loop('deep', 'hum', { gain: clamp(0.014 + depth / 5200, 0, 0.065), freq: 31 + Math.sin(t * 0.07) * 2, tone: 0.3 })
    audio.loop('fall', 'rain', { gain: 0.42 * clamp(1 - h.water.fall / 34, 0, 1) ** 2 * quiet, tone: 0.55 })
    audio.loop('stream', 'sea', { gain: 0.34 * clamp(1 - h.water.stream / 13, 0, 1) * quiet, tone: 2.4 })
    audio.loop('under', 'sea', { gain: h.under ? 0.5 : 0, tone: 0.5 })
    audio.loop('slip', 'wind', { gain: clamp((Math.hypot(h.body.vx, h.body.vy, h.body.vz) - 7) / 16, 0, 0.5), tone: 2 })
    if (h.shaking > 0) audio.loop('rock', 'roll', { gain: 0.6, tone: 0.5 })
    else audio.loop('rock', 'roll', { gain: 0 })

    if ((this.drip -= dt) < 0 && !h.under) {
      this.drip = 0.5 + Math.random() * (h.biome === 'mine' ? 7 : 3.4)
      const a = Math.random() * 6.28,
        d = 3 + Math.random() * 12
      this.w.sfx('caveDrip', { x: h.focus.x + Math.cos(a) * d, y: h.focus.y, z: h.focus.z + Math.sin(a) * d }, { gain: 0.5, range: 28 })
    }
    if ((this.odd -= dt) < 0) {
      // Deeper and lonelier means more of them, and stranger ones.
      this.odd = (17 + Math.random() * 32) / (1 + depth / 200 + (alone ? 0.7 : 0))
      const list: Sfx[] = depth < 35 ? ['caveWind', 'caveRocks', 'caveWind'] : depth < 90 ? ['caveWind', 'caveGroan', 'caveRocks', 'caveSkitter'] : ['caveGroan', 'caveWail', 'caveKnock', 'caveSkitter', 'caveRocks', 'caveWind', 'caveWail']
      const a = Math.random() * 6.28,
        d = 14 + Math.random() * 16
      this.w.sfx(list[Math.floor(Math.random() * list.length)], { x: h.focus.x + Math.cos(a) * d, y: h.focus.y - 3, z: h.focus.z + Math.sin(a) * d }, { gain: 0.9, range: 48, rate: 0.75 + Math.random() * 0.4 })
    }
    if (h.dead) return
    const strain = Math.max(1 - h.body.energy, h.choke, h.weak * 0.8, h.lit ? 0 : 0.35)
    if ((this.breath -= dt) < 0 && !h.under) {
      this.breath = 3.6 - strain * 2.1
      if (strain > 0.2 || h.v.me!.mask) audio.play('caveBreath', { gain: 0.16 + strain * 0.55, rate: (h.v.me!.mask ? 0.72 : 1) + strain * 0.25 })
    }
    const fear = Math.max(h.weak, threat * 0.9, h.v.me!.st === 'down' ? 1 : 0, h.v.me!.breath < 10 ? 0.8 : 0)
    if ((this.heart -= dt) < 0) {
      this.heart = 1.15 - fear * 0.55
      if (fear > 0.25) audio.play('caveHeart', { gain: fear * 0.75 })
    }
  }
  dispose() {
    this.w.audio.hall = 0
  }
}
