import { describe, expect, it } from 'vitest'
import { place, rules } from './data'
import { deck, frontOf, generate, isInside } from './ground'
import { Nav } from './nav'
import { Sim } from './sim'
import { bit, body, pack, step } from './walk'

const dt = 1 / 60
function land(id: string) {
  const s = new Sim(19, { crew: 0, contract: 1 }, () => 'pilot')
  s.join('pilot', 'Pilot')
  const me = s.mate('pilot')!
  s.setHero(me, 'quill')
  s.phase = 'space'
  const p = place(id)!
  Object.assign(s.ship, { x: p.at[0], y: p.at[1], z: p.at[2] + p.size + 40 })
  s.land(id)
  for (let i = 0; i < (rules.landing + 0.1) / dt; i++) s.tick(dt)
  expect(s.phase).toBe('ground')
  let seq = 0
  const use = (x: number, y: number, z: number, yaw: number) => {
    Object.assign(me.body, { x, y, z, yaw, pitch: 0, vx: 0, vy: 0, vz: 0 })
    for (const bits of [bit.use, bit.use, 0]) {
      s.action(me.id, {
        type: 'move',
        id: '',
        n: 0,
        key: pack(++seq, { mx: 0, mz: 0, yaw, pitch: 0, bits }),
      })
      s.tick(dt)
    }
  }
  return { s, use }
}
describe('landed ship', () => {
  it.each(['halo', 'violet'])('isolates door controls from cockpit departure on %s', (id) => {
    const { s, use } = land(id)
    const g = s.level.ground
    expect(g.rampOpen).toBe(true)
    expect(g.hit(0, deck, 7.45, 0.3, 1.8)).toBeUndefined()
    use(-1.95, deck, 6, Math.PI)
    expect(s.phase).toBe('ground')
    expect(s.view('pilot').rampOpen).toBe(false)
    expect(g.hit(0, deck, 7.45, 0.3, 1.8)?.look).toBe('ramp')
    expect(g.floor(0, 9, 1.5)).toBeCloseTo(0)
    use(-1.95, 0, 9, 0)
    expect(g.rampOpen).toBe(true)
    expect(g.floor(0, 9, 1.5)).toBeGreaterThan(0.5)
    use(-1.95, deck, 6, Math.PI)
    use(-1.95, deck, 6, Math.PI)
    expect(g.rampOpen).toBe(true)
    expect(s.phase).toBe('ground')
    use(0, deck, -6, 0)
    expect(s.phase).toBe('launch')
  })
})

describe('facility exploration', () => {
  it('varies the passages and connects the floors, vault and searchable containers', () => {
    const layouts = new Set<string>()
    for (let seed = 1; seed <= 10; seed++) {
      const lv = generate(seed % 2 ? 'moss' : 'violet', seed)
      const stairs = lv.rooms.filter((q) => q.type === 'stairs')
      expect([2, 3]).toContain(stairs.length)
      expect(lv.vault.y).toBe(0.5 - stairs.length * 4)
      layouts.add(lv.rooms.map((q) => [q.x, q.z, q.chamber].join()).join('/'))
      const sizes = lv.rooms.map((q) => lv.rooms.filter((o) => o.chamber === q.chamber).length)
      expect(new Set(sizes)).toEqual(new Set([1, 2, 4]))
      expect(lv.rooms.some((q) => q.type === 'hall')).toBe(true)
      const vault = lv.rooms.findIndex((q) => q.type === 'vault')
      expect(lv.links.get(vault)).toHaveLength(1)
      expect(lv.doors.some((q) => q.y === lv.vault.y - 0.5)).toBe(true)
      lv.ground.open.fill(true)
      const nav = new Nav(lv)
      for (const c of lv.caches.filter((q) => q.room >= 0)) {
        expect(c.y).toEqual(lv.rooms[c.room].y)
        expect(nav.distance(lv.gates[0].in, frontOf(c), 0)).toBeLessThan(700)
      }
    }
    expect(layouts.size).toBeGreaterThan(6)
  })

  it('walks down and back up every staircase and casts to the correct floor', () => {
    const lv = generate('violet', 50)
    const stairs = lv.rooms.filter((q) => q.type === 'stairs')
    expect([2, 3]).toContain(stairs.length)
    for (const t of stairs) {
      for (const dir of [1, -1]) {
        const b = body('quill')
        Object.assign(b, { x: t.x, y: t.y + dir * 2, z: t.z - 7 * dir })
        const move = { mx: 0, mz: 1, yaw: dir === 1 ? Math.PI : 0, pitch: 0, bits: 0 }
        for (let tick = 0; tick < 400 && dir * (b.z - t.z) < 7; tick++) {
          step(b, move, dt, lv.ground)
          expect(b.ground).toBe(true)
        }
        expect(dir * (b.z - t.z)).toBeGreaterThanOrEqual(7)
        expect(b.y).toBeCloseTo(t.y - 2 * dir)
        const eye = { x: b.x, y: b.y + 1.5, z: b.z }
        expect(lv.ground.cast(eye, { x: 0, y: -1, z: 0 }, 12)).toBeCloseTo(1.5)
      }
    }
  })

  it('keeps most creatures below the entry floor and a guard by the vault', () => {
    const { s } = land('violet')
    const inside = s.mobs.filter((m) => isInside(m.x))
    expect(inside.length).toBeGreaterThan(1)
    expect(inside.length).toBeLessThanOrEqual(10)
    const deep = inside.filter((m) => s.level.rooms[s.roomOf(m)].level > 1)
    expect(deep.length).toBeGreaterThan(inside.length / 2)
    expect(inside.some((m) => Math.hypot(m.x - s.level.vault.x, m.z - s.level.vault.z) < 5)).toBe(true)
    expect(inside.every((m) => m.y >= s.level.ground.elevation(m.x, m.z))).toBe(true)
    expect(s.stash.filter((q) => q === 'nest').length).toBeLessThanOrEqual(1)
  })
})
