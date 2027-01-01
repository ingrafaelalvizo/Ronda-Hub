import { expect, it } from 'vitest'
import { ball, join, sculpt } from './sculpt'

// Every edge of a closed surface belongs to exactly two triangles.
const open = (index: ArrayLike<number>) => {
  const edges = new Map<string, number>()
  for (let i = 0; i < index.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = index[i + k],
        b = index[i + ((k + 1) % 3)],
        key = Math.min(a, b) + '/' + Math.max(a, b)
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
  return [...edges.values()].filter((n) => n !== 2).length
}
it.each([0.02, 0.021, 0.0223, 0.0237, 0.025])('closes the surface up to the rim of a %f grid', (size) => {
  const solid = join(0.05, ball([0, 0, 0], [0.2, 0.15, 0.3]), ball([0.12, 0, 0.1], [0.1, 0.1, 0.1])),
    g = sculpt(
      solid,
      { x: [-0.23, 0.25], y: [-0.18, 0.18], z: [-0.33, 0.33], size: () => size },
      () => [1, 1, 1],
      () => [[0, 1]],
    )
  expect(g.index!.count).toBeGreaterThan(600)
  expect(open(g.index!.array)).toBe(0)
})
