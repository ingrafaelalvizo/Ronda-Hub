import { describe, expect, it } from 'vitest'
import { Pilot } from './pilot'
import {
  advance,
  assist,
  bit,
  clone,
  drift,
  par,
  plan,
  quality,
  start,
  stepOf,
  tidy,
  unpack,
  type Kind,
} from './proc'

const kinds: Kind[] = [
  'rx',
  'shot',
  'drip',
  'xray',
  'cast',
  'splinter',
  'stitch',
  'toy',
  'appendix',
  'heart',
  'eye',
  'therapy',
  'cpr',
  'fix',
  'power',
]
function perform(kind: Kind, seed: number, level: number, wobble = 0, site = kind === 'xray' ? 'arm' : '') {
  const o = start(kind, seed, level, site),
    hand = new Pilot(wobble)
  for (let i = 0; i < 60 * 200 && !o.done; i++) advance(o, tidy(hand.sample(o)), 1 / 60)
  return o
}
describe('procedures', () => {
  it.each(kinds)('%s can be completed cleanly at every level', (kind) => {
    for (const level of [0, 1, 2])
      for (const seed of [3, 41, 777, 5120]) {
        const o = perform(kind, seed, level)
        const where = [kind, seed, level, stepOf(o)?.text, JSON.stringify(o.a), o.why].join(' ')
        expect(o.done, where).toBe(1)
        expect(o.slips, where).toBeLessThan(2)
        expect(o.t, where).toBeLessThan(par[kind] * 1.6)
        expect(quality(o), where).toBeGreaterThan(0.85)
      }
  })
  it('punishes a shaky hand in heart surgery more than in a simple cut', () => {
    const shaky = (kind: Kind) => [1, 2, 3, 4].reduce((n, s) => n + perform(kind, s, 1, 0.045).slips, 0)
    expect(shaky('heart')).toBeGreaterThan(shaky('stitch'))
    expect(shaky('heart')).toBeGreaterThan(5)
  })
  it('moves the heart under the hand', () => {
    const o = start('heart', 5, 1)
    o.at = 3
    const ys = Array.from({ length: 60 }, (_, i) => drift(o, i / 60)[1])
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.04)
  })
  it('needs the steps in order and real time', () => {
    const o = start('toy', 9, 1)
    // Holding every button in one place finishes nothing.
    for (let i = 0; i < 1200; i++) advance(o, { x: 0, y: 0, b: i % 2 ? 63 : 0, k: 0 }, 1 / 60)
    expect(o.at).toBe(0)
    expect(perform('toy', 9, 1).t).toBeGreaterThan(14)
  })
  it('replays to the same state on the client and the server', () => {
    const a = start('appendix', 12, 1),
      hand = new Pilot(0.01),
      tape = []
    for (let i = 0; i < 1500; i++) {
      const s = tidy(hand.sample(a))
      tape.push(s)
      advance(a, s, 1 / 60)
    }
    const b = clone(start('appendix', 12, 1))
    for (const s of tape) advance(b, s, 1 / 60)
    expect(b).toEqual(a)
  })
  it('gives helpers real power', () => {
    const o = start('appendix', 4, 1)
    o.at = 3
    o.wet = 0.8
    for (let i = 0; i < 90; i++) assist(o, { x: 0.1, y: 0, b: bit.down, k: 0 }, 1 / 60)
    expect(o.wet).toBeLessThan(0.1)
    expect(assist(o, { x: 0, y: 0, b: bit.back, k: 0 }, 1 / 60).pass).toBe(true)
    const c = start('cpr', 4, 1)
    for (let i = 0; i < 200; i++) assist(c, { x: 0, y: 0, b: bit.down | bit.gas, k: 0 }, 1 / 60)
    expect(c.air).toBeGreaterThan(1)
    expect(c.power).toBe(1)
  })
  it('rejects malformed hand packets', () => {
    for (const bad of ['', 'x', '1,2,3', '1,NaN,0,0,0', '0,0,0,0,0', '1.5,0,0,0,0', '1,1e999,0,0,0'])
      expect(unpack(bad)).toBeUndefined()
    expect(unpack('5,99,-99,999,77')!.sample).toEqual({ x: 1.6, y: -1.1, b: 39, k: 4 })
  })
  it('keeps every target inside the field', () => {
    for (const kind of kinds)
      for (let seed = 1; seed < 60; seed++)
        for (const s of plan(kind, seed, 2))
          for (const p of ['push', 'plunge', 'angle', 'timing', 'swab', 'breath'].includes(s.kind)
            ? [s.pts[0]]
            : s.pts)
            expect(Math.abs(p[0]) < 1.2 && Math.abs(p[1]) < 0.75, kind + s.text).toBe(true)
  })
})
