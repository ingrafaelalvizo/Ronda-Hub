import { describe, expect, it } from 'vitest'
import { hulls, type DeckId, type HullId } from './data'
import { decks, onDeck, plans, route, sightline, slide, walkable } from './decks'
import { rng } from '../common/net'

const ids = Object.keys(decks) as DeckId[]
describe.each(ids)('%s deck', (id) => {
  const d = decks[id]
  it('starts people on free floor', () => {
    for (const s of d.spawn) expect([s.x, s.z, walkable(d, s.x, s.z, 0.35)]).toEqual([s.x, s.z, true])
  })
  it('reaches every spot on foot', () => {
    for (const s of d.spots) {
      expect([s.id, walkable(d, s.x, s.z, 0.35)]).toEqual([s.id, true])
      const way = route(d, d.spawn[0], s)
      expect([s.id, way.length > 0]).toEqual([s.id, true])
      // Walk the route with the same function players use.
      let at = { x: d.spawn[0].x, z: d.spawn[0].z }
      for (const p of way)
        for (let i = 0; i < 2000 && Math.hypot(p.x - at.x, p.z - at.z) > 0.05; i++) {
          const l = Math.hypot(p.x - at.x, p.z - at.z),
            k = Math.min(1, 0.1 / l)
          at = slide(d, at, { x: at.x + (p.x - at.x) * k, z: at.z + (p.z - at.z) * k }, 0.35)
        }
      expect([s.id, Math.hypot(s.x - at.x, s.z - at.z) < 0.3]).toEqual([s.id, true])
    }
  })
  it('never lets a walker leave', () => {
    const r = rng(id.length * 77)
    let at = { x: d.spawn[0].x, z: d.spawn[0].z },
      a = 0
    for (let i = 0; i < 3000; i++) {
      if (r() < 0.08) a = r() * 6.28
      const step = r() < 0.02 ? 4 : 0.12
      at = slide(d, at, { x: at.x + Math.sin(a) * step, z: at.z + Math.cos(a) * step }, 0.35)
      if (!walkable(d, at.x, at.z, 0.35)) throw Error('left the deck at ' + at.x + ',' + at.z)
    }
    // Someone far outside comes back to the spawn point, then takes the step.
    const back = slide(d, { x: 999, z: 999 }, { x: 999.1, z: 999 }, 0.35)
    expect(walkable(d, back.x, back.z, 0.35)).toBe(true)
    expect(Math.hypot(back.x - d.spawn[0].x, back.z - d.spawn[0].z)).toBeLessThan(0.2)
    const bad = slide(d, at, { x: NaN, z: Infinity }, 0.35)
    expect(walkable(d, bad.x, bad.z, 0.35)).toBe(true)
  })
  it('puts people where they can stand', () => {
    for (const p of d.posts) expect([p.x, p.z, onDeck(d, p.x, p.z)]).toEqual([p.x, p.z, true])
  })
  it('has unique spots', () => {
    expect(new Set(d.spots.map((s) => s.id)).size).toBe(d.spots.length)
  })
})
it('gives every crewed ship its stations', () => {
  for (const [id, h] of Object.entries(hulls) as [HullId, (typeof hulls)[HullId]][]) {
    if (!h.flyable || !h.deck) continue
    const d = decks[h.deck]
    for (const kind of ['pilot', 'engine', 'exit', 'wardrobe', 'map', 'brig', 'hold'] as const)
      expect([id, kind, d.spots.some((s) => s.kind === kind)]).toEqual([id, kind, true])
    expect(d.spots.some((s) => s.kind === 'medbay' || s.kind === 'bunk')).toBe(true)
    expect(d.spots.filter((s) => s.kind === 'gunner').map((s) => s.n)).toEqual(
      Array.from({ length: h.turrets }, (_, n) => n),
    )
  }
  for (const id of ['concord', 'lantern', 'synod'] as const) {
    for (const kind of [
      'hangar',
      'exit',
      'jobs',
      'shop',
      'shipyard',
      'wardrobe',
      'bar',
      'stage',
      'arcade',
    ] as const)
      expect([id, kind, decks[id].spots.some((s) => s.kind === kind)]).toEqual([id, kind, true])
    expect(decks[id].spots.filter((s) => s.kind === 'egg' && s.text).length).toBeGreaterThanOrEqual(2)
    expect(decks[id].posts.length).toBeGreaterThanOrEqual(10)
    expect(plans[id].bay).toBeTruthy()
  }
  expect(decks.hauler.spots.filter((s) => s.kind === 'crate')).toHaveLength(6)
})
it('blocks sight through walls', () => {
  expect(sightline(decks.corsair, { x: 0, z: -6 }, { x: 0, z: 11.5 })).toBe(false)
  expect(sightline(decks.warden, { x: 0.8, z: 0.6 }, { x: 0.8, z: 4 })).toBe(true)
})
