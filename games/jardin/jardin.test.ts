import { expect, it } from 'vitest'
import garden from './server'
import { make } from '../arts/testkit'
import { flood, makeGarden, type Garden } from './model'
it('generates restorable gardens and guarantees that all buds can be irrigated', () => {
  for (let level = 0; level < 3; level++)
    for (let seed = 0; seed < 40; seed++) {
      const { g, solution } = makeGarden(level, false, seed, 'p0', false)
      g.tiles.forEach((t, i) => (t.shape = solution[i]))
      expect(flood(g).size).toBe(g.tiles.length)
    }
})
it('finishes three gardens in sequence using only player actions', () => {
  const { view, go, result } = make(garden, 2, { mode: 'story' })
  for (let level = 0; level < 3; level++) {
    const g: Garden = view()
    expect(g.level).toBe(level)
    const { solution } = makeGarden(level, false, g.key, '', false)
    g.tiles.forEach((tile, i) => {
      for (let n = 0; n < 4 && tile.shape !== solution[i]; n++)
        go(i % 2, { type: 'turn', index: i, shape: tile.shape, key: g.key })
    })
    expect(flood(g).size).toBe(g.tiles.length)
    g.tiles.forEach((t, i) => {
      if (t.target >= 0) go(i % 2, { type: 'paint', index: i, color: t.target, key: g.key })
    })
    expect(g.done).toBeTruthy()
    go(0, { type: 'next', key: g.key })
  }
  expect(result()?.length).toBe(2)
})
it('keeps other artists marks on undo', () => {
  const { view, go } = make(garden, 6, { mode: 'free' })
  const line = { color: '#334477', width: 4, points: [1, 2] }
  for (let i = 0; i < 6; i++) go(i, { type: 'line', key: view().key, line })
  go(2, { type: 'clear', key: view().key })
  expect(view().strokes.length).toBe(5)
})
