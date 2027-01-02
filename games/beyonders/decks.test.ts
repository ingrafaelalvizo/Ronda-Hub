import { describe, expect, it } from 'vitest'
import { hulls, type DeckId, type HullId } from './data'
import {
  areaAt,
  decks,
  onDeck,
  padFor,
  padSize,
  plans,
  route,
  sightline,
  slide,
  viewOf,
  walkable,
} from './decks'
import { services } from './services'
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
  it('has seats that somebody can reach', () => {
    expect(d.seats!.length).toBeGreaterThan(0)
    for (const s of d.seats!) {
      let ok = false
      for (let a = 0; a < 6.28 && !ok; a += 0.4)
        for (const r of [0.5, 0.8, 1.2])
          ok ||= walkable(d, s.x + Math.sin(a) * r, s.z + Math.cos(a) * r, 0.35)
      expect([s.x, s.z, ok]).toEqual([s.x, s.z, true])
      expect(s.y).toBeGreaterThan(0.3)
      expect(s.y).toBeLessThan(1)
    }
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

describe.each(['concord', 'lantern', 'synod'] as const)('%s hangar', (id) => {
  const d = decks[id],
    pads = d.pads!
  it('has room for every size', () => {
    expect(pads.length).toBeGreaterThanOrEqual(8)
    expect(pads.filter((p) => p.r >= hulls.harrow.length / 2)).toHaveLength(2)
    expect(pads.filter((p) => p.r >= 18).length).toBeGreaterThanOrEqual(5)
    const hall = d.zones.find((z) => z.kind === 'hangar')!
    expect([hall.w! >= 70, hall.d! >= 110, hall.h >= 26]).toEqual([true, true, true])
    expect(d.spawn.length).toBeGreaterThanOrEqual(8)
    for (const s of d.spawn) expect(areaAt(d, s.x, s.z)).toBe('hangar')
  })
  it('keeps the pads apart', () => {
    // Pads stand square to the hall, so their footprints are plain boxes.
    const boxes = pads.map((p) => {
      const [w, l] = padSize(p.r),
        side = Math.abs(Math.sin(p.yaw)) > 0.5
      return { x: p.x, z: p.z, w: side ? l : w, d: side ? w : l }
    })
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach((b, j) => {
        const apart = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2
        expect([i, i + 1 + j, apart]).toEqual([i, i + 1 + j, true])
      }),
    )
  })
  it('lets crews board and look at their ship', () => {
    pads.forEach(({ board }, i) => {
      for (const [x, z] of [
        [0, 0],
        [0.5, 0],
        [-0.5, 0],
        [0, 0.5],
        [0, -0.5],
      ])
        expect([i, walkable(d, board.x + x, board.z + z, 0.35)]).toEqual([i, true])
      expect([i, route(d, d.spawn[0], board).length > 0]).toEqual([i, true])
      const v = viewOf(d, i)!
      expect([i, walkable(d, v.x, v.z, 0.35)]).toEqual([i, true])
      // Forward is (-sin yaw, -cos yaw).
      const l = Math.hypot(pads[i].x - v.x, pads[i].z - v.z)
      expect((-Math.sin(v.yaw) * (pads[i].x - v.x) - Math.cos(v.yaw) * (pads[i].z - v.z)) / l).toBeCloseTo(1)
    })
  })
  it('hands out the smallest free pad', () => {
    const taken: number[] = []
    for (let i = 0; i < 2; i++) {
      const n = padFor(id, 'harrow', taken)
      expect(pads[n].r).toBeGreaterThanOrEqual(41)
      taken.push(n)
    }
    expect(padFor(id, 'harrow', taken)).toBe(-1)
    expect(pads[padFor(id, 'talon', [])].r).toBeLessThan(12)
    expect(pads[padFor(id, 'warden', [])].r).toBeLessThan(25)
    expect(
      padFor(
        d,
        'talon',
        pads.map((_, i) => i),
      ),
    ).toBe(-1)
  })
  it('shows the way to every service', () => {
    const { ways } = plans[id]
    for (const kind of ['jobs', 'shop', 'shipyard', 'wardrobe', 'bar', 'medbay', 'map'] as const) {
      expect(services[kind]).toBeTruthy()
      const way = ways.find((w) => w.kind === kind)!,
        end = way.pts[way.pts.length - 1],
        near = Math.min(
          ...d.spots.filter((s) => s.kind === kind).map((s) => Math.hypot(s.x - end.x, s.z - end.z)),
        )
      expect([kind, near < 2]).toEqual([kind, true])
      for (const p of way.pts) expect([kind, p.x, p.z, onDeck(d, p.x, p.z)]).toEqual([kind, p.x, p.z, true])
    }
  })
})
