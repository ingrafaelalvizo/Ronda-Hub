import { it, expect, vi } from 'vitest'
import { games, catalog } from './catalog'
import { template, createExample } from '../game-sdk/template'
import { modules } from '../../apps/server/registry'
import { existsSync } from 'node:fs'
it('validates all modules and their default limits', () => {
  for (const g of games) {
    expect(modules.has(g.id)).toBe(true)
    expect(existsSync('games/' + g.id + '/client.tsx')).toBe(true)
    expect(g.limits(g.defaults)).toEqual([g.min, g.max])
    expect(g.validate({ ...g.defaults, rogue: 0 })).toBe(false)
    expect(existsSync('apps/web/public' + g.cover)).toBe(true)
  }
})
it('keeps unpublished content out and rejects duplicate entries and external scripts', () => {
  expect(catalog([...games, template])).toEqual(games)
  expect(() => catalog([...games, ...games])).toThrow()
  expect(() => catalog([{ ...template, published: true, integration: 'link' }])).toThrow()
  expect(catalog([{ ...template, published: true }])).toHaveLength(1)
})
it('the template checks membership, rejects invalid actions and ends once', () => {
  const finish = vi.fn()
  const api = createExample({
    matchId: 'm',
    ownerId: 'u',
    options: {},
    players: () => [],
    now: Date.now,
    load: vi.fn(),
    save: vi.fn(),
    hasAudio: () => false,
    ownsAudio: () => false,
    changed: vi.fn(),
    finish,
    emit: vi.fn(),
  })
  api.join({ id: 'u', name: 'Test', handle: 'player', avatar: 0 })
  api.action('other', { type: 'done' })
  api.action('u', { type: 'done', score: 2 })
  expect(finish).not.toHaveBeenCalled()
  api.action('u', { type: 'done' })
  api.action('u', { type: 'done' })
  expect(finish).toHaveBeenCalledTimes(1)
  api.dispose()
})
