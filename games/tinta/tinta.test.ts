import { expect, it } from 'vitest'
import ink from './server'
import { make } from '../arts/testkit'
import { prompts } from './prompts'
const strokes = [{ points: [13, 12, 33, 11], color: '#223344', width: 4 }]
function start(n: number) {
  return make(ink, n, { length: 3, seconds: 30, challenge: 0 })
}
it('keeps secret duel prompts apart and crosses the interpretation', () => {
  const { view, go, advance } = start(2)
  expect(new Set(prompts).size).toBeGreaterThanOrEqual(40)
  expect(view().task.previous.text).not.toEqual(view(1).task.previous.text)
  go(0, { type: 'send', round: 1, strokes })
  expect(JSON.stringify(view(1))).not.toContain('#223344')
  go(1, { type: 'send', round: 1, strokes })
  expect(view().task.previous.author).toBe('p1')
  expect(view(1).task.previous.author).toBe('p0')
  expect(JSON.stringify(view(1))).not.toContain('chains')
  advance(30001)
  expect(view().mode).toBe('show')
})
for (const n of [3, 6, 10])
  it('rotates pages once and restores a private draft with ' + n + ' players', () => {
    const { view, api, go, ids, advance } = start(n)
    ids.forEach((id, i) => go(i, { type: 'send', round: 0, text: 'secret-' + id }))
    for (let i = 0; i < n; i++) {
      expect(view(i).task.previous.text).toBe('secret-p' + ((i + n - 1) % n))
      expect(JSON.stringify(view(i))).not.toContain('secret-p' + i)
    }
    go(0, { type: 'draft', round: 1, strokes })
    api.join({ id: 'p0', name: 'p0', avatar: 0, handle: 'p0' })
    expect(view().task.draft.strokes).toEqual(strokes)
    go(0, { type: 'send', round: 1, strokes: [{ ...strokes[0], points: [-1, 4] }] })
    expect(view().ready).toEqual([])
    ids.forEach((_, i) => go(i, { type: 'send', round: 1, strokes }))
    go(0, { type: 'send', round: 1, strokes })
    expect(view().round).toBe(2)
    expect(view().ready).toEqual([])
    advance(31000)
    api.leave('p0')
    expect(view(1).host).toBe('p1')
    for (let i = 0; i < n; i++) go(1, { type: 'skip', start: view(1).start })
    expect(view(1).mode).toBe('vote')
    go(1, { type: 'vote', index: 1 })
    go(1, { type: 'vote', index: 0 })
    advance(36000)
    expect(view(1).winner).toBe(1)
  })
