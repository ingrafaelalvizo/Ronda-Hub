import { expect, test } from 'vitest'
import { duration, kinds, puzzle, solve, task, validate, type Kind } from './puzzles'

const boards = (kind: Kind, n = 60) =>
  Array.from({ length: 4000 }, (_, i) => puzzle(i * 7 + 1))
    .filter((p) => p.kind === kind)
    .slice(0, n)
    .map((p) => ({ ...p, started: 1000 }))
test.each(kinds)('%s boards are fair, repeatable and checked', (kind) => {
  const list = boards(kind)
  expect(list).toHaveLength(60)
  for (const p of list) {
    expect(task(p)).toEqual(task({ ...p, started: 9 }))
    const at = kind === 'orbit' ? 1000 + (solve(p, 0).elapsed ?? 0) : 5000
    expect(validate(p, solve(p, at - 1000), at)).toBe(true)
    expect(validate(p, solve(p, at - 1000), 500), 'before it starts').toBe(false)
    expect(validate(p, solve(p, at - 1000), 1000 + duration(p) + 5000), 'after it ends').toBe(false)
    for (const bad of [
      null,
      4,
      'x',
      {},
      { picks: [] },
      { picks: [99] },
      { picks: [NaN, 1] },
      { picks: [0, 0] },
      { picks: Array(500).fill(1) },
      { picks: [], elapsed: Infinity },
    ])
      expect(validate(p, bad, at)).toBe(false)
  }
})
test('the same lock never comes twice in a row', () => {
  for (let i = 1; i < 300; i++) for (const k of kinds) expect(puzzle(i, k).kind).not.toBe(k)
})
test('every twin board has exactly one pair', () => {
  for (const p of boards('twin')) {
    const t = task(p)
    if (t.kind === 'twin') expect(new Set(t.icons).size).toBe(t.icons.length - 1)
  }
})
