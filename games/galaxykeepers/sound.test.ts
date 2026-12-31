import { describe, expect, it } from 'vitest'
import { places } from './data'
import { expeditionMusic, huntCalls } from './sound'

const landing = { phase: 'ground', at: 'moss', music: false, over: null, raid: undefined } as const

describe('Galaxy Keepers sound', () => {
  it('limits the ominous score to the exposed surface of dangerous worlds', () => {
    for (const world of places) {
      const v = { ...landing, at: world.id }
      expect(expeditionMusic(v, 'ground', false) === 'wastes').toBe(world.kind === 'danger')
      expect(expeditionMusic(v, 'ground', true)).not.toBe('wastes')
      expect(expeditionMusic(v, 'inside', false)).toBeNull()
    }
  })

  it('keeps the ship radio local and stops music indoors even while spectating', () => {
    const radio = { ...landing, music: true }
    expect(expeditionMusic(radio, 'ground', true)).toBe('party')
    expect(expeditionMusic(radio, 'ground', false)).toBe('wastes')
    expect(expeditionMusic(radio, 'inside', true)).toBeNull()
    expect(expeditionMusic({ ...landing, phase: 'space', at: '' }, 'space', true)).toBe('space')
  })

  it('gives audible hunters distinct voices without revealing hidden or silent creatures', () => {
    const calls = [huntCalls.brute, huntCalls.listener, huntCalls.skitter]
    expect(calls).not.toContain(undefined)
    expect(new Set(calls).size).toBe(calls.length)
    for (const kind of ['shade', 'mimic', 'skinner', 'hart', 'widow', 'bearer'] as const)
      expect(huntCalls[kind]).toBeUndefined()
  })
})
