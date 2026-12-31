import { describe, it, expect } from 'vitest'
import { frames, places, rules } from './data'
import { Sim } from './sim'
import { newGiant, stepGiant } from './haunt'
import { Lock } from './walk'

const dt = 1 / 60
function arrive(world = 'moss') {
  const s = new Sim(5, { crew: 0, contract: 1 }, () => 'pilot')
  s.join('pilot', 'Crew')
  s.phase = 'space'
  s.canLand = () => ''
  s.land(world)
  for (let i = 0; i < (rules.landing + 0.1) * 60; i++) s.tick(dt)
  expect(s.phase).toBe('ground')
  s.mobs = []
  return s
}

describe('Longer flights', () => {
  it('separates all destinations and fits either free model without replacing the ship inventory', () => {
    for (const a of places)
      for (const b of places)
        if (a !== b) {
          expect(Math.hypot(...a.at.map((v, i) => v - b.at[i]))).toBeGreaterThan(750)
        }
    const s = arrive('halo')
    const yard = s.level.spots.find((q) => q.id === 'yard')!
    Object.assign(s.crew[0].body, { x: yard.x, y: yard.y, z: yard.z })
    const included = frames.map((f, i) => (f.dlc ? i : -1)).filter((i) => i >= 0)
    expect(included).toHaveLength(2)
    s.credits = 0
    s.ship.paint = 4
    s.ship.guns[1] = 2
    for (const n of included) {
      s.action('pilot', { type: 'outfit', id: 'frame', key: '', n })
      expect(s.view('pilot').ship).toMatchObject({ frame: n, paint: 4, guns: [0, 2, 0] })
      expect(s.credits).toBe(0)
    }
  })
  it('rolls for an ambush once per flight and keeps it rare even when carrying cargo', () => {
    const s = new Sim(31, { danger: 'hard', crew: 0 })
    const flights = () => {
      let n = 0
      for (let i = 0; i < 1000; i++) {
        s.pirates.reset()
        if (Number.isFinite(s.pirates.due)) n++
      }
      return n
    }
    const empty = flights()
    s.place({ id: s.uid(), kind: 'idol', value: 80 }, { x: 0, y: 1.2, z: 3 })
    expect(s.cargo.length).toBe(1)
    const full = flights()
    expect(empty).toBeGreaterThan(20)
    expect(empty).toBeLessThan(100)
    expect(full).toBeGreaterThan(empty)
    expect(full).toBeLessThan(160)
    Object.assign(s.ship, { speed: 44, throttle: 0.65 })
    while (Number.isFinite(s.pirates.due)) s.pirates.reset()
    for (let i = 0; i < 250; i++) s.pirates.tick(1)
    expect(s.pirates.raid).toBeUndefined()
  })
})

function night() {
  const s = arrive()
  s.day = rules.night + 10
  const q = s.crew[0],
    b = q.body,
    ground = s.level.ground
  const walker = newGiant(s, 77, 1)
  Object.assign(b, { x: 40, y: ground.height(40, 0), z: 0 })
  Object.assign(walker, {
    x: 40,
    z: 14.5,
    yaw: 0,
    target: q.id,
    mood: 'hunt',
    passive: false,
    watchAt: s.time,
  })
  walker.feet.forEach((f, i) => Object.assign(f, { x: 37.4 + i * 5.2, z: walker.z }))
  s.giants = [walker]
  const advance = (seconds: number, speed = 0) => {
    for (let i = 0; i < seconds * 60; i++) {
      s.time += dt
      if (speed && b.lock === Lock.free) {
        b.z -= speed * dt
        b.y = ground.height(b.x, b.z)
      }
      stepGiant(s, walker, dt)
    }
  }
  const untilReach = () => {
    for (let i = 0; i < 300 && walker.mood !== 'reach'; i++) advance(dt)
    expect(walker.mood).toBe('reach')
  }
  return { s, q, b, walker, advance, untilReach }
}

describe('Outdoor encounters', () => {
  it('lifts a caught crewmate, swallows them, and leaves a recoverable tag', () => {
    const { s, q, b, walker, advance, untilReach } = night()
    untilReach()
    advance(1.2)
    expect(walker.mood).toBe('lift')
    expect(b.lock).toBe(Lock.held)
    expect(s.view(q.id).me?.giantGrab).toBe(true)
    advance(1.6)
    expect(b.y).toBeGreaterThan(10)
    advance(1.6)
    expect(b.lock).toBe(Lock.dead)
    expect(s.view(q.id).me?.giantGrab).toBe(false)
    expect(s.fx.some((f) => f.k === 'wound')).toBe(true)
    const tag = s.items.find((item) => item.from === q.id)!
    expect(Math.hypot(tag.x - 40, tag.z)).toBeLessThan(1)
    expect(tag.y).toBeLessThan(2)
  })
  it('can catch a walker but a sprint during the reach evades the fingers', () => {
    const a = night()
    a.advance(16, 4.3)
    expect(a.b.lock).toBeGreaterThanOrEqual(Lock.held)
    const b = night()
    b.untilReach()
    b.advance(2, 6.65)
    expect(b.b.lock).toBe(Lock.free)
    expect(b.walker.mood).toBe('idle')
  })
  it('lets a harmless walker stare and turn away', () => {
    const { walker, b, advance } = night()
    Object.assign(walker, { mood: 'loom', passive: true })
    advance(4)
    expect(walker.mood).toBe('idle')
    expect(b.lock).toBe(Lock.free)
  })
  it('shares an unarmed observer that fades when approached and leaves the player alone', () => {
    const { s, b, q } = night()
    for (let i = 0; i < 60 * 60 && !s.watcher.at; i++) s.watcher.tick(s, dt)
    const p = s.watcher.at!
    expect(p).toBeDefined()
    for (let i = 0; i < 120; i++) s.watcher.tick(s, dt)
    expect(s.view(q.id).watcher?.opacity).toBe(1)
    const hp = q.hp
    Object.assign(b, { x: p.x, y: p.y, z: p.z })
    for (let i = 0; i < 60; i++) s.watcher.tick(s, dt)
    expect(p.opacity).toBeGreaterThan(0)
    expect(p.opacity).toBeLessThan(1)
    for (let i = 0; i < 90; i++) s.watcher.tick(s, dt)
    expect(s.view(q.id).watcher).toBeUndefined()
    expect(q.hp).toBe(hp)
    expect(s.mobs).toHaveLength(0)
    s.hurt(q, 1, p, 'pool')
    expect(s.fx.some((f) => f.k === 'wound')).toBe(false)
    s.hurt(q, 1, p, 'hart')
    expect(s.fx.some((f) => f.k === 'wound')).toBe(true)
  })
})
