import { expect, it } from 'vitest'
import booth from './server'
import { make } from '../arts/testkit'
it('filters audio by participant, allows only line owner edits and schedules the premiere', () => {
  const { ctx, view, go, events, advance, result } = make(booth, 3, { film: 0 })
  const pcm = Buffer.alloc(4096, 1).toString('base64')
  const clip = { type: 'voice', index: 0, version: 0, pcm }
  go(1, clip)
  expect(view().lines[0].voiced).toBe(false)
  go(0, clip)
  expect(view().lines[0].voiced).toBe(true)
  expect(JSON.stringify(view(1))).not.toContain(pcm)
  ctx.canHear = (a, b) => a !== 'p2' && b !== 'p2'
  go(2, { type: 'listen', index: 0 })
  expect(events).toHaveLength(0)
  go(1, { type: 'listen', index: 0 })
  expect(events[0].to).toBe('p1')
  for (let i = 0; i < 3; i++) go(i, { type: 'ready', value: true })
  expect(view().phase).toBe('screen')
  advance(32000)
  go(1, { type: 'vote', index: 0 })
  go(1, { type: 'vote', index: 1 })
  go(0, { type: 'done' })
  expect(result()?.[0].points).toBe(1)
})
it('supports solo and six roles and closes when no one submits', () => {
  for (const count of [1, 6]) {
    const { view, advance, result } = make(booth, count, { film: 1 })
    expect(new Set(view().lines.map((l: any) => l.owner)).size).toBe(count)
    advance(181000)
    advance(32000)
    advance(46000)
    expect(result()?.length).toBe(count)
  }
})
