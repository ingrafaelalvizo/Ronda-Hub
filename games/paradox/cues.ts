// Sound and particles for everything that happens in a chamber.
import type { World } from '../common/stage'
import type { Gates } from './gates'
import type { Hero } from './hero'
import { portals, suits } from './theme'

export type Fall = { slot: number; x: number; y: number; vx: number; vy: number; cause: number }
export type Host = {
  w: World
  gates: Gates
  me: number
  hero: (slot: number) => Hero | undefined
  fall: (f: Fall) => void
  bolt: (slot: number, side: number, x: number, y: number, hit: boolean, nx: number, ny: number) => void
}
export function cue(h: Host, e: [string, number, number, ...number[]]) {
  const [kind, x, y, a = 0, b = 0, c = 0, d = 0, f = 0, g = 0] = e,
    { w } = h,
    at = { x, y, z: 0 },
    mine = a === h.me,
    suit = suits[a % 4]
  switch (kind) {
    case 'die': {
      h.fall({ slot: a, x, y, vx: c, vy: d, cause: b })
      if (b === 0) {
        w.fx.burst('splash', x, y - 0.4, 0.3, { color: [0xc6ff5a, 0x8dff3a], n: 30, speed: 7 })
        w.fx.burst('steam', x, y, 0.3, { color: 0xd6ff9a, n: 8 })
        w.sfx('splash', at)
        w.sfx('steam', at, { gain: 0.6 })
      } else if (b === 3) {
        w.fx.burst('dust', x, y, 0.4, { color: [0xaab4c8, 0xffffff], n: 16, speed: 4 })
        w.sfx('crash', at, { gain: 0.5, rate: 1.4 })
      } else if (b !== 5) {
        w.fx.burst('sparks', x, y, 0.4, {
          n: 34,
          color: b === 4 ? [0xffffff, 0xcfe0ff] : [0xff7a5a, 0xffd0a0],
        })
        w.fx.burst('smoke', x, y, 0.3, { n: 5, size: 0.4 })
        w.sfx(b === 4 ? 'hit' : 'blast', at, { gain: 0.55 })
      }
      if (mine) {
        w.shake(b === 5 ? 0.1 : 0.42)
        w.sfx('powerdown', undefined, { gain: 0.4, rate: 1.5 })
      }
      return
    }
    case 'spawn':
      w.fx.burst('magic', x, y, 0.3, { color: [suit, 0xffffff], n: 18, speed: 4 })
      w.fx.burst('shock', x, y, 0, { color: suit, size: 0.5, grow: 5 })
      return w.sfx('pop', at, { gain: 0.8 })
    case 'blink':
      w.fx.burst('magic', x, y, 0.3, { color: [suit, 0xffffff], n: 20 })
      return w.sfx('portal', at, { rate: 1.4, gain: 0.7 })
    case 'slam':
      w.fx.burst('dust', x, y, 0.4, {
        n: 14,
        color: [0x9aa6bd, 0xd9dfea],
        speed: 4,
        dir: [0, 1, 0],
        area: a * 0.4,
      })
      w.fx.burst('sparks', x, y + 0.1, 0.6, { n: 10 })
      w.shake(
        Math.max(
          0,
          0.34 -
            Math.hypot(x - (h.hero(h.me)?.root.position.x ?? x), y - (h.hero(h.me)?.root.position.y ?? y)) *
              0.02,
        ),
      )
      return w.sfx('thud', at, { gain: 1, rate: 0.8, range: 40 })
    case 'record':
      return w.sfx('beep', at, { gain: 0.6, rate: 1.3 })
    case 'echo':
      w.fx.burst('magic', x, y, 0.3, { color: [suit, 0xc8f4ff], n: 22, speed: 3.4 })
      w.fx.burst('shock', x, y, 0, { color: 0x9fe8ff, size: 0.7, grow: 5 })
      return w.sfx('rewind', at, { gain: 0.9, rate: 1.25 })
    case 'erase':
      w.fx.burst('magic', x, y, 0.3, { color: 0x9fe8ff, n: 16, speed: 2 })
      return w.sfx('remove', at, { gain: 0.6 })
    case 'miss':
      return mine ? w.sfx('empty', at, { gain: 0.5 }) : undefined
    case 'flip':
      w.fx.burst('magic', x, y + 1, 0.4, { n: 7, color: 0xbff6ff })
      return w.sfx('servo', at, { rate: 1.5 })
    case 'grab':
    case 'lift':
      return w.sfx('pick', at, { gain: 0.9 })
    case 'drop':
      w.fx.burst('dust', x, y - 0.4, 0.3, { n: 4, size: 0.24, speed: 1.4 })
      return w.sfx('place', at, { gain: 0.8 })
    case 'lever':
      w.fx.burst('sparks', x, y + 0.4, 0, { n: 8, speed: 3.5 })
      w.sfx('relay', at)
      return w.sfx('servo', at, { gain: 0.8, rate: b ? 1.15 : 0.8 })
    case 'throw':
      h.hero(a)?.pop(2)
      return w.sfx('swipe', at, { gain: 0.9 })
    case 'fire':
      return h.bolt(a, b, c, d, !!f, g, e[9] ?? 0)
    case 'bonk':
      w.fx.burst('magic', x, y + 0.5, 0.4, { color: [0xffe45c, 0xffffff], n: 16, speed: 5 })
      w.fx.burst('shock', x, y, 0.2, { size: 0.4, grow: 6 })
      if (mine) w.shake(0.5)
      w.sfx('bump', at, { gain: 1 })
      return w.sfx('bell', at, { gain: 0.35, rate: 1.6 })
    case 'thud':
      w.fx.burst('dust', x, y - 0.35, 0.3, { n: Math.min(8, Math.round(a)), size: 0.24, speed: 1.6 })
      return b
        ? w.sfx('tap', at, { gain: Math.min(1, a / 10) })
        : w.sfx('wood', at, { gain: Math.min(0.9, a / 11), rate: 0.7 })
    case 'lost':
      w.fx.burst('steam', x, y + 0.4, 0, { n: 8 })
      return w.sfx('steam', at, { gain: 0.7 })
    case 'born':
      w.fx.burst('magic', x, y, 0.4, { color: 0x8fe4ff, n: 16 })
      return w.sfx('pop', at, { rate: 0.7 })
    case 'pass':
      w.fx.burst('magic', x, y, 0.3, { n: 8 })
      w.fx.burst('magic', a, b, 0.3, { n: 8 })
      return w.sfx('plop', { x: a, y: b, z: 0 }, { gain: 0.7 })
    case 'launch':
      w.fx.burst('flash', x, y, 0.3, { color: 0xffd98a, size: 1.4 })
      return w.sfx('laser', at, { rate: 0.5, gain: 0.5, range: 40 })
    case 'catch':
      w.fx.burst('magic', x, y, 0.4, { color: [0xffd24a, 0xffffff], n: 28, speed: 5 })
      return w.sfx('power', at, { gain: 0.9 })
    case 'ping':
      w.fx.burst('sparks', x, y, 0.2, { n: 5, speed: 3.5 })
      return w.sfx('tap', at, { gain: 0.35, rate: 1.7, range: 30 })
    case 'fizz':
      w.fx.burst('smoke', x, y, 0.2, { n: 3, size: 0.3 })
      return
    case 'check':
      w.fx.burst('confetti', x, y + 1, 0.2, { n: 16, speed: 5 })
      return w.sfx('notify', at, { gain: 0.8 })
    case 'duck':
      w.fx.burst('magic', x, y, 0.4, { color: [0xffd02e, 0xffffff], n: 30, speed: 5 })
      return w.sfx('star', at)
    case 'crew':
      w.fx.burst('magic', x, y + 0.4, 0.2, { color: suits, n: 34, speed: 6, dir: [0, 1, 0], spread: 0.6 })
      return w.sfx('powerup', at)
    case 'exit':
      w.fx.burst('confetti', x, y + 1, 0.4, { n: 90, speed: 10 })
      return w.sfx('success')
  }
}
// The portal bolt reaches its wall.
export function splat(
  h: Host,
  slot: number,
  side: number,
  x: number,
  y: number,
  hit: boolean,
  nx: number,
  ny: number,
) {
  const { w } = h,
    color = portals[slot % 4][side],
    at = { x, y, z: 0 }
  if (hit) {
    h.gates.pulse(slot, side)
    w.fx.burst('magic', x + nx * 0.2, y + ny * 0.2, 0.2, {
      color: [color, 0xffffff],
      n: 20,
      speed: 4.5,
      dir: [nx, ny, 0],
      spread: 0.6,
    })
    w.sfx('portal', at, { gain: 0.75, rate: side ? 1.12 : 1.4 })
  } else {
    w.fx.burst('sparks', x + nx * 0.1, y + ny * 0.1, 0.3, {
      color: [color, 0xffffff],
      n: 14,
      speed: 4,
      dir: [nx, ny, 0],
    })
    w.fx.burst('smoke', x + nx * 0.2, y + ny * 0.2, 0.2, { n: 2, size: 0.25 })
    w.sfx('error', at, { gain: 0.35, rate: 1.5 })
  }
}
