import { describe, expect, it } from 'vitest'
import { frames, places, rules } from './data'
import { generate, inShip, isInside, space, type Level, type V } from './ground'
import { deck, falcon, falconFrame, layoutOf, middle, plan } from './layout'
import { Nav } from './nav'
import { Sim, type Mate } from './sim'
import { bit, body, Lock, step } from './walk'

const dt = 1 / 60
const million = layoutOf(falconFrame)
const at = (q: readonly number[], y = deck): V => ({ x: q[0], y, z: q[1] })
const flat = (a: V, b: V) => Math.hypot(a.x - b.x, a.z - b.z)
// Steers a real walking body along the flow field. Returns 0 on arrival, or how close it got.
function walk(lv: Level, nav: Nav, from: V, to: V, near: number, seconds = 30) {
  const b = Object.assign(body('quill'), from)
  let best = Infinity
  for (let n = 0; n < seconds * 60; n++) {
    const d = flat(b, to)
    best = Math.min(best, d)
    if (d < near) return 0
    const way = nav.toward(b, to, 0),
      aim = way ?? to
    step(b, { mx: 0, mz: 1, yaw: Math.atan2(b.x - aim.x, b.z - aim.z), pitch: 0, bits: 0 }, dt, lv.ground)
  }
  return best
}
const run = (s: Sim, t: number) => {
  for (let i = 0; i < t * 60; i++) s.tick(dt)
}
const start = (bots = 0, frame = falconFrame, options = {}) => {
  const s = new Sim(5, { crew: bots, contract: 1, ...options }, () => 'p0')
  s.join('p0', 'Ada')
  s.phase = 'space'
  if (frame) s['refit'](frame)
  return s
}
const land = (s: Sim, id: string) => {
  s.canLand = () => ''
  s.land(id)
  run(s, rules.landing + 0.1)
  expect(s.phase).toBe('ground')
}
const act = (s: Sim, type: string, a = {}) => s.action('p0', { type, id: '', key: '', n: 0, ...a })
const put = (c: Mate, p: V) => Object.assign(c.body, p, { vx: 0, vy: 0, vz: 0 })

describe('the Million Falcon', () => {
  it('is the sixth hull and leaves the others on the shared cabin', () => {
    expect(frames[falconFrame].name).toBe('Million Falcon')
    for (let n = 0; n < falconFrame; n++) expect(layoutOf(n)).toBe(layoutOf(0))
    const ids = (n: number) =>
      layoutOf(n)
        .spots.map((q) => q.id)
        .sort()
    expect(ids(falconFrame)).toEqual(ids(0))
  })
  it('counts the round rooms as aboard, but not the gaps between them', () => {
    const { lounge, deckhouse, engine, bunks, front, cockpit } = falcon
    for (const q of [lounge, deckhouse, engine, bunks, front, cockpit, { x: 0, z: middle }])
      expect(inShip({ x: q.x, y: deck, z: q.z }, falconFrame)).toBe(true)
    for (const q of [
      [-6, -9],
      [9, 3],
      [0, 14],
      [-12, 0],
    ])
      expect(inShip(at(q), falconFrame), q.join()).toBe(false)
    expect(inShip(at([9, -10]), 0)).toBe(false)
  })
  it('walks from every spawn to every station', () => {
    const lv = space(falconFrame),
      nav = new Nav(lv),
      goals = million.spots.filter((q) => q.id !== 'release')
    for (const from of [...million.start, million.home, million.entry, million.revive]) {
      expect(!!lv.ground.hit(from[0], deck, from[1], 0.34, 1.7), 'spawn ' + from).toBe(false)
      for (const q of goals) expect(walk(lv, nav, at(from), q, 1.5), from + ' to ' + q.id).toBe(0)
    }
  })
  it('connects every seat, duty and dance floor with the hold both ways', () => {
    const lv = space(falconFrame),
      nav = new Nav(lv),
      home = at(million.home)
    for (const p of [
      ...million.bay,
      ...million.duties.map(([x, z]) => [x, z]),
      ...million.pairs.flat(),
      ...million.dance.map((q) => q.at),
      ...million.seats.map((q) => q.out),
      ...million.gunners,
      million.bench,
      million.relay,
      million.unload,
    ]) {
      expect(!!lv.ground.hit(p[0], deck, p[1], 0.3, 1.7), 'room to stand at ' + p).toBe(false)
      expect(walk(lv, nav, at(p), home, 0.9), p + ' to the hold').toBe(0)
      expect(walk(lv, nav, home, at(p), million.reach), 'the hold to ' + p).toBe(0)
    }
  })
  it('keeps a wandering body inside the curved walls', () => {
    const lv = space(falconFrame)
    for (let n = 0; n < 24; n++) {
      const b = Object.assign(body('quill'), at(million.start[n % 8]))
      let yaw = n
      for (let i = 0; i < 1500; i++) {
        if (i % 50 === 0) yaw += 1.1 + n * 0.17
        step(b, { mx: 0, mz: 1, yaw, pitch: 0, bits: i % 90 ? bit.run : bit.jump }, dt, lv.ground)
      }
      expect(b.y).toBeGreaterThan(deck - 0.05)
      expect(plan(b.x, b.z), b.x + ' ' + b.z).toBeLessThan(0.05)
    }
  })
  it('opens onto every world through the ramp, with no scenery in the hull', () => {
    for (const { id } of places) {
      const lv = generate(id, 3, 4, falconFrame)
      lv.ground.rampOpen = true
      const nav = new Nav(lv),
        out = { x: 0, y: lv.ground.elevation(0, 13), z: 13 },
        home = at(million.home)
      expect(walk(lv, nav, home, out, 1.2), id + ' out').toBe(0)
      expect(walk(lv, nav, out, home, 1.2), id + ' in').toBe(0)
      for (const p of lv.props)
        if (!isInside(p.x) && p.y > -2)
          expect(flat(p, at([0, middle])), id + ' ' + p.kind).toBeGreaterThan(falcon.rim - 0.5)
    }
  })
  it('sends AI gunners to both turrets when pirates attack', () => {
    const s = start(4, falconFrame, { danger: 'hard' })
    Object.assign(s.ship, { x: 0, y: 900, z: 0, speed: 60, throttle: 1, auto: false })
    s.pirates.due = 0
    run(s, 9)
    expect(s.raid).toBe(true)
    const posts = s.crew.filter((c) => c.body.lock === Lock.seat).map((c) => c.body.post)
    expect(posts).toEqual(expect.arrayContaining([1, 2]))
  })
  it('takes the crew down to a world and back to space', () => {
    const s = start(3)
    land(s, 'moss')
    s.mobs = []
    for (const c of s.crew) expect(inShip(c.body, falconFrame), c.name).toBe(true)
    s.launch()
    for (let i = 0; i < 60 * (rules.launch + 1) && s.phase !== 'space'; i++) {
      for (const c of s.crew) put(c, at(million.home))
      s.tick(dt)
    }
    expect(s.phase).toBe('space')
    expect(s.level.frame).toBe(falconFrame)
    expect(s.crew.every((c) => c.body.lock !== Lock.dead)).toBe(true)
    s['use'](s.mate('p0')!, 'helm')
    expect(s.ship.pilot).toBe('p0')
    const [x, z] = million.seats[0].at
    expect(s.mate('p0')!.body).toMatchObject({ x, z, lock: Lock.seat })
  })
})

describe('swapping hulls at Halo Bazaar', () => {
  it('moves the crew and the cargo into the new cabin and back', () => {
    const s = start(3, 0)
    land(s, 'halo')
    const me = s.mate('p0')!,
      bots = s.crew.filter((c) => c.bot),
      yard = s.level.spots.find((q) => q.id === 'yard')!
    s.items.push({ id: 9001, kind: 'gem', value: 40, ...at([2, 4]), vy: 0 })
    for (const frame of [falconFrame, 0]) {
      for (const c of bots) put(c, at(s.plan.home))
      put(me, { x: yard.x, y: s.level.ground.elevation(yard.x, yard.z), z: yard.z })
      act(s, 'outfit', { id: 'frame', n: frame })
      expect([s.ship.frame, s.level.frame]).toEqual([frame, frame])
      for (const { body: b } of bots) {
        expect(inShip(b, frame)).toBe(true)
        expect(!!s.level.ground.hit(b.x, b.y, b.z, 0.3, 1.6)).toBe(false)
      }
      expect(inShip(me.body, frame)).toBe(false)
      const gem = s.items.find((q) => q.id === 9001)!
      expect(inShip(gem, frame)).toBe(true)
      expect(flat(gem, yard)).toBeGreaterThan(10)
    }
  })
})
