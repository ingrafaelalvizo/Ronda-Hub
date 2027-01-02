import { expect, it } from 'vitest'
import { Stream, Timeline } from './predict'
import { liveWriter } from '../../apps/server/live'

// A friend runs at 6 m/s. The server sends 20 updates a second over a line with the given lateness.
function watch(late: (i: number) => number, stamped = true) {
  const clock = new Stream(),
    line = new Timeline<{ x: number }>(90, undefined, clock)
  const offset = -41_000 // the two clocks never agree
  const arrivals: { at: number; sent: number; x: number }[] = []
  let order = 0
  for (let i = 0; i < 400; i++) {
    order = Math.max(order, i * 50 + late(i)) // one ordered connection
    arrivals.push({ at: order, sent: i * 50, x: i * 0.3 })
  }
  let biggest = 0,
    back = 0,
    prev: number | undefined
  for (let t = 0; t < 19_000; t += 1000 / 60) {
    while (arrivals.length && arrivals[0].at <= t) {
      const a = arrivals.shift()!
      clock.note(stamped ? a.sent + offset : undefined, 'match', t)
      line.push({ x: a.x }, t)
    }
    const s = line.at(t)
    if (!s) continue
    if (prev !== undefined && t > 6000) {
      biggest = Math.max(biggest, s.x - prev)
      back = Math.max(back, prev - s.x)
    }
    prev = s.x
  }
  return { biggest, back, behind: 18.99 * 6 - prev! }
}
const step = 6 / 60
let seed = 7
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296

it('moves a friend evenly on a good line, without extra delay', () => {
  const r = watch(() => 40)
  expect(r.biggest).toBeLessThan(step * 1.1)
  expect(r.back).toBe(0)
  expect(r.behind).toBeLessThan(6 * 0.16)
})

it('hides uneven arrival, which used to show as jumps', () => {
  const uneven = () => 70 + random() * 90
  const now = watch(uneven),
    before = watch(uneven, false)
  expect(now.biggest).toBeLessThan(step * 1.6)
  expect(now.back).toBeLessThan(0.01)
  expect(now.biggest).toBeLessThan(before.biggest * 0.7)
})

it('carries a friend through a short stall', () => {
  const r = watch((i) => 50 + (i % 60 > 54 ? (60 - (i % 60)) * 50 : 0))
  expect(r.biggest).toBeLessThan(step * 4)
  expect(r.back).toBeLessThan(0.15)
})

it('teleports when the game does', () => {
  const clock = new Stream(),
    line = new Timeline<{ x: number }>(90, undefined, clock)
  const seen: number[] = []
  for (let t = 0; t < 1000; t += 10) {
    if (t % 50 === 0) line.push({ x: t < 500 ? 0 : 100 }, t)
    seen.push(line.at(t)!.x)
  }
  expect(seen.at(-1)).toBe(100)
  expect(Math.max(...seen)).toBe(100)
})

it('stops sending views to a player who is not receiving them, and goes on with the newest', () => {
  const sent: any[] = []
  const write = liveWriter((json, complete) => {
    sent.push(JSON.parse(json))
    complete?.()
  })
  const view = (i: number) => write({ type: 'view', matchId: 'm', state: i })
  view(0)
  write.seen(1)
  for (let i = 1; i < 60; i++) view(i)
  expect(sent.length).toBeLessThan(12)
  write({ type: 'notice', message: 'still gets through' })
  expect(sent.at(-1).type).toBe('notice')
  write.seen(4)
  expect(sent.at(-1).state).toBe(59)
  write.seen(9999)
  write.seen(-1)
})
