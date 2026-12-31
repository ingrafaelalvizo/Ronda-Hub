import { expect, test } from 'vitest'
import { period, weatherAt } from './weather'

test('squalls and daylight breaks recur from match time with no sudden changes', () => {
  let last = weatherAt(0, false)
  for (let i = 1; i <= period * 60; i++) {
    const w = weatherAt(i / 60, false)
    if (Math.abs(last.daylight - w.daylight) > 0.003) throw Error('daylight jump at ' + i)
    if (Math.abs(last.flash - w.flash) > 0.065) throw Error('flash jump at ' + i)
    last = w
  }
  expect(last).toEqual(weatherAt(0, false))
  const storm = weatherAt(11, false),
    clear = weatherAt(35, false)
  expect(storm.daylight).toBe(0)
  expect(clear.daylight).toBe(1)
  expect(storm.fogDistance).toBeGreaterThan(100)
  expect(storm.fogDistance).toBeLessThan(clear.fogDistance)
  expect(storm.rain).toBeGreaterThan(clear.rain)
  expect(storm.exposure).toBeLessThan(clear.exposure)
  expect(weatherAt(35 + period * 2, false)).toEqual(clear)
})

test('thunder follows the cloud pulse, reduced motion keeps the gradual light change only', () => {
  expect(weatherAt(13.42, false)).toMatchObject({ flash: 1, thunder: false })
  expect(weatherAt(14.3, false).thunder).toBe(true)
  for (const t of [0, 13.42, 14.3, 33.5, 45, 68.3]) {
    expect(weatherAt(t, true)).toEqual({ ...weatherAt(t, false), flash: 0, thunder: false })
  }
})
