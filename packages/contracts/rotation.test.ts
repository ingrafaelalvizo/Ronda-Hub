import { it, expect } from 'vitest'
import { games } from './catalog'
import { featuredFirst, dayNumber } from './rotation'
it('features distinct games at local midnight, covering the whole catalog twice per cycle', () => {
  const day = dayNumber(new Date(2026, 11, 31, 23, 59))
  expect(dayNumber(new Date(2027, 0, 1))).toBe(day + 1)
  const ids = games.map((g) => g.id),
    seen = new Set()
  for (let d = day; d < day + games.length; d++) {
    const order = featuredFirst(ids, d)
    expect(new Set(order)).toEqual(new Set(ids))
    expect(
      order.slice(0, 2).some((id) =>
        featuredFirst(ids, d + 1)
          .slice(0, 2)
          .includes(id),
      ),
    ).toBe(false)
    seen.add(order[0])
  }
  expect(seen.size).toBe(ids.length)
})
