import { expect, it, vi } from 'vitest'
import { recipes } from '../common/audio'
import { kinds } from './data'
import { ImpactDriver, motorMix, partSound } from './sound'

it('gives every garage part a contact sound and separates rubber, steel and plastic', () => {
  expect(Object.keys(partSound).sort()).toEqual(Object.keys(kinds).sort())
  expect(new Set([partSound.disc, partSound.wheel, partSound.battery]).size).toBe(3)
  for (const [name, recipe] of Object.entries(recipes)) {
    if (!name.startsWith('shop')) continue
    expect(recipe.l.length).toBeGreaterThanOrEqual(2)
    for (const layer of recipe.l) {
      expect(layer.f).toBeGreaterThan(0)
      expect(layer.g).toBeGreaterThan(0)
      expect(layer.t).toBeGreaterThan(layer.a ?? 0)
    }
  }
})

it('runs the air motor before seating, then hammers under load and cuts off once', () => {
  const sound = { loop: vi.fn(), play: vi.fn() }
  const gun = new ImpactDriver(sound)
  gun.turn(1 / 60, false, 0)
  const free = sound.loop.mock.calls[0][2]
  expect(free.gain).toBeGreaterThan(0)
  expect(sound.play).not.toHaveBeenCalled()
  for (let i = 0; i < 60; i++) gun.turn(1 / 60, true, 120)
  expect(sound.loop.mock.calls[1][2].freq).toBeLessThan(free.freq)
  expect(sound.play.mock.calls.length).toBeGreaterThanOrEqual(13)
  expect(sound.play.mock.calls.length).toBeLessThanOrEqual(15)
  gun.stop()
  gun.stop()
  expect(sound.loop).toHaveBeenLastCalledWith('gun', 'shopAir', { gain: 0 })
  expect(sound.play.mock.calls.filter(([name]) => name === 'shopPressure')).toHaveLength(1)
  sound.play.mockClear()
  gun.turn(1 / 60, false, 0)
  gun.stop(false)
  expect(sound.play).not.toHaveBeenCalled()
})

it('darkens the idle, drops power on a rough engine and respects mute', () => {
  const idle = motorMix(46, 0.5, 0, false)
  const rough = motorMix(46, 0.5, 0, true)
  expect(rough.gain).toBeLessThan(idle.gain)
  expect(rough.freq).toBeLessThan(idle.freq)
  expect(motorMix(120, 0.5, 0, false).tone).toBeGreaterThan(idle.tone)
  expect(motorMix(1040, 0.5, 0, false).freq).toBeLessThan(200)
  expect(motorMix(120, 0, 0.6, true).gain).toBe(0)
})
