import { describe, expect, it } from 'vitest'
import { place, places, rules } from './data'
import { inShip, isInside } from './ground'
import { layoutOf } from './layout'
import { Sim, type Mate } from './sim'
import { gapTo } from './space'
import { weatherOf } from './biomes'
import { advance, load, medals } from './medals'

const { pad } = layoutOf(0)
const dt = 1 / 60
const run = (s: Sim, t: number) => {
  for (let i = 0; i < t * 60; i++) s.tick(dt)
}
const put = (c: Mate, x: number, y: number, z: number) =>
  Object.assign(c.body, { x, y, z, vx: 0, vy: 0, vz: 0 })
function crew(n = 3, seed = 4) {
  const s = new Sim(seed, { crew: 0, contract: 1 }, () => 'p0')
  for (let i = 0; i < n; i++) s.join('p' + i, 'P' + i)
  for (const c of s.crew) s.setHero(c, 'soldier')
  s.phase = 'space'
  return s
}
function landed(world = 'moss', n = 3) {
  const s = crew(n)
  s.canLand = () => ''
  s.land(world)
  run(s, rules.landing + 0.1)
  s.mobs = []
  for (const c of s.crew) put(c, 0, 1.2, 3)
  return s
}
const press = (s: Sim, id: string, key: string) => s.action(id, { type: 'teleport', key, id: '', n: 0 })

describe('teleporter', () => {
  it('brings back one random person from outside and then recharges for a minute', () => {
    const s = landed()
    const [a, b, c] = s.crew
    put(a, pad.x, pad.y, pad.z)
    press(s, 'p0', 'back')
    expect(s.tele.mode).toBe('')
    put(b, 0, 0, 30)
    put(c, 4, 0, 34)
    press(s, 'p0', 'back')
    run(s, rules.charge + 0.1)
    expect([b, c].filter((q) => inShip(q.body))).toHaveLength(1)
    expect(a.feats.saves).toBe(1)
    press(s, 'p0', 'back')
    run(s, rules.charge + 0.1)
    expect([b, c].filter((q) => inShip(q.body))).toHaveLength(1)
    run(s, rules.teleport)
    press(s, 'p0', 'back')
    run(s, rules.charge + 0.1)
    expect([b, c].every((q) => inShip(q.body))).toBe(true)
  })
  it('needs somebody at the panel, or a Tech anywhere for the recall', () => {
    const s = landed()
    const [a, b] = s.crew
    put(a, 0, 0, 30)
    put(b, 0, 0, 34)
    press(s, 'p0', 'back')
    expect(s.tele.mode).toBe('')
    a.body.hero = 'tech'
    press(s, 'p0', 'in')
    expect(s.tele.mode).toBe('')
    press(s, 'p0', 'back')
    expect(s.tele.mode).toBe('back')
    for (const junk of ['', 'x', '__proto__']) press(s, 'p0', junk)
  })
  it('drops people on different levels, leaves heavy cargo behind and cancels when they step off', () => {
    const levels = new Set<number>()
    const s = landed('violet')
    const a = s.crew[0]
    for (let i = 0; i < 14; i++) {
      put(a, pad.x, pad.y, pad.z)
      s.tele.wait = 0
      a.hp = a.body.lock = 0
      a.hp = 100
      a.bag = [{ id: 900 + i, kind: 'core', value: 90 }]
      press(s, 'p0', 'in')
      run(s, rules.charge + 0.1)
      expect(isInside(a.body.x)).toBe(true)
      expect(a.bag).toEqual([])
      expect(s.level.ground.hit(a.body.x, a.body.y, a.body.z, 0.3, 1.5)).toBeUndefined()
      levels.add(s.level.rooms[s.roomOf(a.body)].level)
      s.mobs = []
    }
    expect(levels.size).toBeGreaterThan(1)
    put(a, pad.x, pad.y, pad.z)
    s.tele.wait = 0
    press(s, 'p0', 'in')
    put(a, 0, 1.2, 4)
    run(s, rules.charge + 0.1)
    expect(inShip(a.body)).toBe(true)
  })
})
describe('approach', () => {
  it('lands the ship when a pilot flies straight at any world', () => {
    for (const p of places.filter((q) => q.kind !== 'fuel')) {
      const s = crew(1)
      const at = place(p.id)!.at
      Object.assign(s.ship, {
        x: at[0],
        y: at[1],
        z: at[2] + p.size + 260,
        yaw: 0,
        pitch: 0,
        speed: 50,
        throttle: 1,
      })
      s.ship.pilot = 'p0'
      const hull = s.ship.hull
      for (let i = 0; i < 60 * 20 && s.phase === 'space'; i++) {
        s.ship.throttle = 1
        s.tick(dt)
        expect(gapTo(s.ship, p), p.id).toBeGreaterThan(-1)
      }
      expect(s.phase, p.id).toBe('landing')
      expect(s.ship.hull, p.id).toBe(hull)
    }
  })
})
describe('weather and achievements', () => {
  it('changes between visits and stays the same for the whole crew', () => {
    const seen = new Set(Array.from({ length: 40 }, (_, i) => weatherOf('pines', i * 31 + 7)))
    expect(seen.size).toBeGreaterThan(1)
    expect(weatherOf('storm', 99)).toBe(weatherOf('storm', 99))
  })
  it('records the best result once and never loses progress', () => {
    const s = landed()
    const me = s.crew[0]
    const empty = { best: {}, worlds: [] }
    expect(new Set(medals.map((m) => m.id)).size).toBe(medals.length)
    me.hauled = 320
    me.feats.saves = 1
    me.feats.worlds.push('moss')
    const first = advance(empty, s.view('p0') as never, 'p0')!
    expect(first.fresh.map((m) => m.id)).toContain('recall')
    expect(first.record.best.hoard).toBe(320)
    expect(first.record.worlds).toEqual(['moss'])
    me.hauled = 0
    expect(advance(first.record, s.view('p0') as never, 'p0')).toBeUndefined()
    expect(load().best).toEqual({})
  })
})
