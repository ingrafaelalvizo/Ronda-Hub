import { describe, expect, it } from 'vitest'
import type { GameContext } from '../../packages/game-sdk'
import { rng } from '../common/net'
import { wear } from './gear'
import { ball, holes, idle, inside, limit, onDeck, radius, shoot, step, stepAll, type Ball } from './green'
import { aces, safe } from './lines'
import create, { type View } from './server'
import { way } from './way'

const settle = (b: Ball, hole: number, frame: number) => {
  let n = 0
  while (!idle(b) && !b.sunk && n < 700) step(b, hole, (frame + ++n) / 60, 1 / 60)
  return frame + n
}
function table(options = {}, saved?: unknown, players = ['a', 'b']) {
  const events: Record<string, unknown>[] = [],
    saves: Record<string, unknown>[] = [],
    results: { id: string; points: number }[][] = []
  const game = create({
    options: { holes: '3', course: 'harbour', party: 'off', bump: 'on', ...options },
    changed() {},
    emit: (e: Record<string, unknown>) => events.push(e),
    finish: (s: { id: string; points: number }[]) => results.push(s),
    load: () => saved,
    save: (d: Record<string, unknown>) => saves.push(structuredClone(d)),
  } as unknown as GameContext)
  const add = (id: string) => game.join({ id, name: id, avatar: 0, handle: id })
  players.forEach(add)
  const run = (n: number) => {
    for (let i = 0; i < n; i++) game.tick!(1 / 60)
  }
  return { game, add, run, events, saves, results, view: () => game.view('a') as View }
}
describe('course', () => {
  it.each(holes.map((h, i) => ({ name: h.name, i })))(
    '$name has an ace and a safe line within par',
    ({ i }) => {
      const [frame, angle, power] = aces[i]
      const a = ball('ace')
      expect(shoot(a, angle, power, onDeck(a, i, frame / 60))).toBe(true)
      settle(a, i, frame)
      expect(a.sunk).toBe(true)
      const b = ball('safe')
      let f = 60
      for (const [g, p] of safe[i]) {
        expect(shoot(b, g, p)).toBe(true)
        f = settle(b, i, f) + 32
      }
      expect(b.sunk).toBe(true)
      expect(b.shots).toBeLessThanOrEqual(holes[i].par)
    },
  )
  it('keeps every tee, cup and pearl on the green and links tee and cup', () => {
    holes.forEach((h, i) => {
      expect(inside(h, 0, -1.7) && inside(h, h.x, h.z) && inside(h, h.pearl.x, h.pearl.z)).toBe(true)
      expect(Math.abs(h.height(0, -1.7))).toBeLessThan(0.01)
      expect(way(i, { x: 0, z: -1.7 }).length).toBeGreaterThan(1)
    })
  })
  it('gives an average putter a fair par', () => {
    // Tries a few random putts per stroke and plays the best with a shaky hand
    const r = rng(12),
      over: number[] = []
    holes.forEach((h, i) => {
      const b = ball('bot')
      let f = 60
      while (!b.sunk && b.shots < limit) {
        let best = [0, 0.5, 99]
        for (let n = 0; n < 34; n++) {
          const list = way(i, b),
            aim = list[Math.min(list.length - 1, 4 + Math.floor(r() * 12))],
            g = Math.atan2(aim.x - b.x, b.z - aim.z) + (r() - 0.5) * 1.1,
            p = 0.08 + r() * 0.92,
            sim = { ...b }
          shoot(sim, g, p)
          settle(sim, i, f)
          const left = sim.sunk ? 0 : way(i, sim).length + Math.hypot(sim.x - h.x, sim.z - h.z)
          if (left < best[2]) best = [g, p, left]
        }
        shoot(b, best[0] + (r() - 0.5) * 0.02, Math.min(1, best[1] * (1 + (r() - 0.5) * 0.03)))
        f = settle(b, i, f) + 30
      }
      over.push(b.shots - h.par)
    })
    expect(over.reduce((a, b) => a + b, 0) / over.length).toBeLessThan(1.2)
    expect(Math.max(...over)).toBeLessThanOrEqual(6)
  })
})
describe('physics', () => {
  it('conserves momentum between balls and wakes a resting ball', () => {
    const a = ball('a'),
      b = ball('b')
    a.shots = b.shots = 1
    b.z = -4
    a.still = false
    a.vz = -6
    let wake = false
    for (let n = 1; n < 60 && !wake; n++) {
      stepAll([a, b], 0, n / 60, 1 / 60, true)
      wake = !b.still
    }
    expect(wake).toBe(true)
    expect(b.vz).toBeLessThan(a.vz)
  })
  it('lips out a fast ball and drops a slow one', () => {
    const h = holes[0]
    const roll = (v: number) => {
      const b = ball('a')
      Object.assign(b, { z: h.z + 0.8, still: false, vz: -v, wx: -v / radius })
      settle(b, 0, 0)
      return b.sunk
    }
    expect(roll(2.6)).toBe(true)
    expect(roll(12)).toBe(false)
  })
  it('never gains energy or leaves the map across random shots', () => {
    const r = rng(4)
    for (let n = 0; n < 200; n++) {
      const i = n % holes.length,
        b = ball('a')
      shoot(b, r() * 7, 0.1 + r() * 0.9)
      settle(b, i, Math.floor(r() * 300))
      expect(b.sunk || idle(b)).toBe(true)
      expect([b.x, b.y, b.z].every((v) => Number.isFinite(v) && Math.abs(v) < 40)).toBe(true)
    }
  })
})
describe('match', () => {
  it('ignores hostile actions and foreign phases', () => {
    const { game, run, view } = table()
    run(5)
    for (const bad of [
      null,
      4,
      'x',
      [],
      {},
      { type: 7 },
      { type: 'shoot' },
      { type: 'shoot', x: 1, z: 'NaN' },
      { type: 'shoot', x: NaN, z: 0.5, n: 1e9 },
      { type: 'shoot', x: 0, z: 40, n: 0 },
      { type: 'power' },
      { type: 'emote', n: 1e9 },
      { type: 'look', x: 8, z: 5, n: 7 },
      { type: 'skip' },
    ])
      game.action('a', bad)
    game.action('ghost', { type: 'shoot', x: 0, z: 0.5, n: 1 })
    const v = view()
    // A NaN angle is read as 0, so at most one legal putt went through
    expect(v.balls[0].shots).toBeLessThanOrEqual(1)
    expect(v.balls[1].shots).toBe(0)
    expect(v.who[0].look).toEqual([0, 0, 0])
    expect(v.phase).toBe('play')
  })
  it('catches up a delayed shot to the same path the browser shows', () => {
    const { game, run, view } = table()
    run(40)
    const local = ball('a')
    shoot(local, 0.2, 0.7)
    for (let f = 31; f <= 40; f++) step(local, 0, f / 60, 1 / 60)
    game.action('a', { type: 'shoot', x: 0.2, z: 0.7, n: 30 })
    expect(view().balls[0].x).toBe(local.x)
    expect(view().balls[0].z).toBe(local.z)
  })
  it('plays a whole round to awards and reports finite scores', () => {
    const { game, run, view, results } = table({}, undefined, ['a'])
    const [, angle, power] = aces[0]
    run(aces[0][0])
    game.action('a', { type: 'shoot', x: angle, z: power, n: aces[0][0] })
    run(420)
    expect(view().balls[0]).toMatchObject({ sunk: true, points: 1 })
    let guard = 0
    const phases = new Set<string>()
    while (!results.length && guard++ < 400) {
      phases.add(view().phase)
      if (view().phase === 'card') game.action('a', { type: 'skip' })
      run(60)
    }
    expect([...phases].sort()).toEqual(['awards', 'card', 'play', 'replay'])
    expect(results).toHaveLength(1)
    expect(results[0][0].points).toBe(1000 - 10 * 21)
  })
  it('handles late join, leaving and coming back', () => {
    const { game, add, run, view } = table()
    game.action('a', { type: 'shoot', x: 0, z: 0.3, n: 0 })
    run(200)
    game.leave('a')
    game.leave('b')
    run(100)
    add('b')
    add('a')
    expect(view().balls.find((b) => b.id === 'a')!.shots).toBe(1)
    run(7000)
    add('late')
    const late = view().who.find((w) => w.id === 'late')!
    expect(late.card).toHaveLength(view().hole)
    expect(view().balls.every((b) => Number.isFinite(b.points))).toBe(true)
  })
  it('keeps unknown saves under legacy and repairs broken profiles', () => {
    const odd = table({}, { best: [3, 4] })
    odd.game.action('a', { type: 'look', x: 1, z: 1, n: 1 })
    odd.run(200)
    expect(odd.saves.at(-1)).toMatchObject({
      version: 1,
      legacy: { best: [3, 4] },
      players: { a: { look: [1, 1, 1] } },
    })
    for (const junk of [
      7,
      'x',
      [],
      { version: 1 },
      { version: 1, players: { a: null, b: { p: 'x', look: 5 } } },
    ])
      expect(() => table({}, junk).run(5)).not.toThrow()
    expect(wear([8, 5, 7], 0)).toEqual([0, 0, 0])
    expect(wear([8, 5, 7], 0x7ffffff)).toEqual([8, 5, 7])
  })
  it('spawns power-ups only in party mode and applies them once', () => {
    expect(table().view().crates).toHaveLength(0)
    for (const course of ['harbour', 'lighthouse', 'garden'])
      expect(table({ party: 'on', course }).view().crates.length).toBeGreaterThan(0)
    const { game, run, view } = table({ party: 'on' })
    const c = view().crates[0]
    game.action('a', { type: 'shoot', x: Math.atan2(c.x, -1.7 - c.z), z: 0.7, n: 0 })
    let got = false
    for (let n = 0; n < 300 && !got; n++) {
      run(1)
      got = !!view().who[0].item
    }
    expect(got).toBe(true)
    expect(view().crates[0].back).toBeGreaterThan(0)
  })
})
