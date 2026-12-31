import { expect, it } from 'vitest'
import booth from './server'
import { make } from '../arts/testkit'
import { duration, scripts } from './model'
import { mix, filters } from './audio'
const pcm = Buffer.alloc(4096, 1).toString('base64')
const take = { type: 'voice', index: 0, version: 0, pcm }
it('lets a running recording finish without extending the edit deadline indefinitely', () => {
  const g = make(booth, 2, { film: 0, mode: 0 })
  g.advance(179900)
  const busy = { type: 'busy', index: 0, version: 0, value: true }
  g.go(0, busy)
  g.advance(200)
  expect(g.view().phase).toBe('edit')
  g.go(1, { ...busy, index: 1 })
  g.go(0, busy)
  expect(g.view().recording).toEqual(['p0'])
  g.advance(7850)
  expect(g.view().phase).toBe('screen')
})
it('keeps blind audio and captions private until the premiere and revokes on leave', () => {
  const g = make(booth, 2, { film: 4, mode: 3 })
  g.go(0, take)
  g.go(0, { type: 'caption', value: 'spoiler', version: 1, index: 0 })
  g.go(1, { type: 'listen', index: 0 })
  expect(g.events).toHaveLength(0)
  expect(g.view(1).lines[0]).toMatchObject({ voiced: false, version: 0, caption: scripts[4].lines[0][0] })
  g.ids.forEach((_, i) => g.go(i, { type: 'ready', value: true }))
  g.go(1, { type: 'listen', index: 0 })
  expect(g.events).toHaveLength(1)
  expect(g.view(1).lines[0].caption).toBe('spoiler')
  g.api.leave('p0')
  expect(g.view(1).lines[0].voiced).toBe(false)
  expect(g.view(1).host).toBe('p1')
})
it('protects the public script, director and recording ownership', () => {
  const g = make(booth, 2, { film: 0, mode: 1 })
  expect(g.view().mood).not.toBe(g.view(1).mood)
  g.ctx.canHear = () => false
  for (const a of [
    null,
    [],
    take,
    { ...take, type: 'caption', value: 'changed' },
    { type: 'pad', index: 0, value: Infinity },
  ])
    g.go(0, a)
  g.go(1, { type: 'music', value: 3 })
  expect(g.view().track).toBe(1)
  expect(g.view().pads[0]).toBe(-1)
  expect(g.view().lines[0].version).toBe(0)
  g.go(0, { type: 'music', value: 3 })
  expect(g.view().track).toBe(3)
})
it('gives every writer a private ending, then shuffles for a single vote per player', () => {
  const g = make(booth, 6, { film: 3, mode: 2 })
  for (let i = 0; i < 6; i++) g.go(i, { type: 'caption', index: 5 + i, version: 0, value: 'ending' + i })
  expect(JSON.stringify(g.view(1))).not.toContain('ending0')
  g.ids.forEach((_, i) => g.go(i, { type: 'ready', value: true }))
  expect(
    g
      .view()
      .lines.slice(5)
      .map((c: any) => c.caption)
      .sort(),
  ).toEqual(g.ids.map((_, i) => 'ending' + i))
  g.advance(58000)
  const own = g.view().lines.findIndex((c: any) => c.caption === 'ending0')
  g.go(0, { type: 'vote', index: own })
  expect(g.view().selected).toBeUndefined()
  g.go(0, { type: 'vote', index: own === 5 ? 6 : 5 })
  expect(g.view().selected).toBeDefined()
})
it('screens every short for 30 seconds and bounds local effects', () => {
  expect(scripts.length).toBeGreaterThanOrEqual(6)
  for (const [film, short] of scripts.entries()) {
    const g = make(booth, 1, { film })
    expect(short.lines.length * duration).toBe(30000)
    g.go(0, { type: 'ready', value: true })
    g.advance(29500)
    expect(g.view().phase).toBe('screen')
    g.advance(2600)
    expect(g.view().phase).toBe('vote')
  }
  filters.forEach((_, i) =>
    expect(mix(new Int16Array(48000), 0.1, 0.99, i).length).toBeLessThanOrEqual(48000),
  )
})
