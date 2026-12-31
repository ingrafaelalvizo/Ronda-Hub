import { expect, it } from 'vitest'
import orbital from './server'
import { make } from '../arts/testkit'
it('keeps offers private, swaps only after approval and prevents duplicated replies', () => {
  const { go, view } = make(orbital, 3, { mode: 'table', rounds: '6' })
  go(0, { type: 'trade', serial: 0, give: 1, want: 0, to: 'p1' })
  expect(view(2).offer).toBeUndefined()
  expect(view(1).hand[1]).toBe(1)
  const reply = { type: 'reply', offer: view().offer.id, serial: 0, accept: true }
  go(1, reply)
  go(1, reply)
  expect(view().hand.slice(0, 2)).toEqual([0, 0])
  expect(view(1).hand.slice(0, 2)).toEqual([1, 1])
  expect(view().fleets[0].hand).toBeUndefined()
})
it('rejects double spending and closes both practice and full tables', () => {
  for (const n of [1, 8]) {
    const { view, go, advance, result } = make(orbital, n, {
      mode: n === 1 ? 'practice' : 'table',
      rounds: '6',
    })
    go(0, { type: 'route', serial: 0, index: 0, cards: [1, 1] })
    expect(view().serial).toBe(0)
    go(0, { type: 'route', serial: 0, index: 0, cards: [1, 3] })
    expect(view().serial).toBe(1)
    go(0, { type: 'route', serial: 0, index: 0, cards: [1, 3] })
    expect(view().serial).toBe(1)
    advance(2200)
    if (n === 1) expect(view().serial).toBe(2)
    for (let i = 0; i < 50; i++) advance(36000)
    expect(result()?.length).toBe(n)
  }
})
