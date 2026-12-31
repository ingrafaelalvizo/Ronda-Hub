import { describe, expect, it } from 'vitest'
import { canReviveAtStation, heroes, places, rules, type HeroId } from './data'
import { generate, inShip, inside, isInside, roomAt } from './ground'
import { Nav } from './nav'
import { Sim, type Mate } from './sim'
import { bit, body, Lock, pack, step } from './walk'
import { rocks } from './space'
import manifest from './manifest'

const dt = 1 / 60
const run = (s: Sim, t: number) => {
  for (let i = 0; i < t * 60; i++) s.tick(dt)
}
function crew(heroes: HeroId[] = ['quill'], bots = 0, seed = 5) {
  const s = new Sim(seed, { crew: bots, contract: 1 }, () => 'p0')
  heroes.forEach((_, i) => s.join('p' + i, 'P' + i))
  heroes.forEach((h, i) => s.setHero(s.mate('p' + i)!, h))
  s.phase = 'space'
  return s
}
function touch(s: Sim, id: string) {
  const p = places.find((q) => q.id === id)!
  Object.assign(s.ship, { x: p.at[0], y: p.at[1], z: p.at[2] + p.size + 40 })
  s.land(id)
  run(s, rules.landing + 0.1)
  expect(s.phase).toBe('ground')
}
let seq = 0
const hold = (
  s: Sim,
  id: string,
  bits: number,
  t: number,
  o: { mz?: number; yaw?: number; pitch?: number } = {},
) => {
  for (let i = 0; i < t * 60; i++) {
    s.action(id, {
      type: 'move',
      id: '',
      n: 0,
      key: pack(++seq, {
        mx: 0,
        mz: o.mz ?? 0,
        yaw: o.yaw ?? s.mate(id)!.body.yaw,
        pitch: o.pitch ?? s.mate(id)!.body.pitch,
        bits,
      }),
    })
    s.tick(dt)
  }
}
const put = (m: Mate, x: number, y: number, z: number) =>
  Object.assign(m.body, { x, y, z, vx: 0, vy: 0, vz: 0 })

describe('levels', () => {
  it('is deterministic, connected and reachable for every world and many seeds', () => {
    for (const p of places.filter((q) => q.kind === 'danger'))
      for (let seed = 1; seed < 14; seed++) {
        const a = generate(p.id, seed),
          b = generate(p.id, seed)
        expect(a.ground.boxes.length).toBe(b.ground.boxes.length)
        expect(a.loot).toEqual(b.loot)
        expect(a.rooms.length).toBeGreaterThan(7)
        a.ground.open.fill(true)
        const nav = new Nav(a),
          tag = p.id + ' ' + seed
        for (const g of a.gates) {
          expect(nav.distance({ x: 0, y: 1.2, z: 3 }, g.out, 0), tag + ' outside').toBeLessThan(400)
          expect(nav.distance(a.gates[0].in, g.in, 0), tag + ' inside').toBeLessThan(400)
        }
        expect(
          nav.distance(a.gates[0].in, { ...a.vault, x: a.vault.x + 2.2 }, 0),
          tag + ' vault',
        ).toBeLessThan(400)
        const lost = a.loot.filter((q) => q.deep && nav.distance(a.gates[0].in, q, 0) === Infinity)
        expect(lost.length, tag + ' loot').toBe(0)
      }
  })
  it('keeps the vault locked at first', () => {
    const lv = generate('moss', 4)
    expect(lv.doors.length).toBeGreaterThan(0)
    expect(new Nav(lv).distance(lv.gates[0].in, { ...lv.vault, x: lv.vault.x + 2.2 }, 0)).toBe(Infinity)
  })
  it('lets only Rocky through a vent', () => {
    let tested = 0
    for (let seed = 1; seed < 9; seed++) {
      const lv = generate('frost', seed)
      for (const v of lv.props.filter((q) => q.kind === 'vent')) {
        const along = v.yaw ? [1, 0] : [0, 1]
        const cross = (h: HeroId) => {
          const b = body(h)
          Object.assign(b, { x: v.x - along[0] * 1.2, y: v.y, z: v.z - along[1] * 1.2 })
          if (lv.ground.hit(b.x, v.y, b.z, 0.5, 1)) return
          for (let i = 0; i < 90; i++)
            step(
              b,
              {
                mx: 0,
                mz: 1,
                yaw: along[0] ? -Math.PI / 2 : Math.PI,
                pitch: 0,
                bits: h === 'rocky' ? 0 : bit.crouch,
              },
              dt,
              lv.ground,
            )
          return (b.x - v.x) * along[0] + (b.z - v.z) * along[1] > 0.5
        }
        const small = cross('rocky')
        if (small === undefined) continue
        expect(small).toBe(true)
        expect(cross('gamory')).toBe(false)
        tested++
      }
    }
    expect(tested).toBeGreaterThan(5)
  })
})
describe('heroes', () => {
  const leap = (h: HeroId, twice = false) => {
    const lv = generate('halo', 1),
      b = body(h)
    Object.assign(b, { x: 0, y: 0, z: 18 })
    let top = 0
    for (let i = 0; i < 150; i++) {
      const jump = i === 5 || (twice && i > 22 && i < 80)
      step(b, { mx: 0, mz: 0, yaw: 0, pitch: 0, bits: jump ? bit.jump : 0 }, dt, lv.ground)
      top = Math.max(top, b.y)
    }
    return top
  }
  const dash = (h: HeroId) => {
    const lv = generate('halo', 1),
      b = body(h)
    Object.assign(b, { x: 0, y: 0, z: 20 })
    for (let i = 0; i < 60; i++)
      step(b, { mx: 0, mz: 1, yaw: Math.PI, pitch: 0, bits: bit.run }, dt, lv.ground)
    return b.z - 20
  }
  it('match their descriptions', () => {
    expect(leap('quill', true)).toBeGreaterThan(5)
    expect(leap('gamory')).toBeGreaterThan(2.6)
    expect(leap('daxer')).toBeLessThan(1.3)
    expect(dash('gamory')).toBeGreaterThan(dash('rocky'))
    expect(dash('rocky')).toBeGreaterThan(dash('quill'))
    expect(dash('daxer')).toBeLessThan(dash('quill'))
    expect(heroes.daxer.hp).toBeGreaterThan(heroes.quill.hp * 2)
    expect(heroes.root.slots).toBeGreaterThan(heroes.quill.slots)
  })
  it('share the standard suit, offer three specialties and never repeat the captain', () => {
    const s = new Sim(1, { crew: 5 }, () => 'p0')
    for (let i = 0; i < 5; i++) s.join('p' + i, 'P' + i)
    expect(s.crew.map((c) => c.body.hero)).toEqual(['tech', 'medic', 'scout', 'tech', 'medic'])
    s.setHero(s.mate('p0')!, 'quill')
    for (let i = 5; i < 8; i++) s.join('p' + i, 'P' + i)
    expect(s.crew.length).toBe(8)
    expect(s.crew.filter((c) => c.body.hero === 'quill').length).toBe(1)
    s.setHero(s.mate('p7')!, 'quill')
    expect(s.crew.filter((c) => c.body.hero === 'quill').length).toBe(1)
  })
  it('can choose a free crew member without changing AI into DLC characters', () => {
    const s = new Sim(1, { crew: 5 }, () => 'p0')
    s.join('p0', 'A')
    expect(s.crew.length).toBe(5)
    for (const h of ['root', 'rocky', 'gamory'] as HeroId[]) {
      s.setHero(s.mate('p0')!, h)
      expect(s.mate('p0')!.body.hero).toBe(h)
      expect(s.crew.filter((c) => c.bot && ['tech', 'medic', 'scout'].includes(c.body.hero))).toHaveLength(4)
    }
  })
})
describe('ship', () => {
  it('autopilot reaches and lands on every world', () => {
    for (const p of places) {
      const s = crew()
      s.credits = 500
      s.ship.fuel = 60
      s.action('p0', { type: 'course', id: p.id, key: '', n: 0 })
      s.action('p0', { type: 'helm', id: 'auto', key: '', n: 0 })
      let t = 0
      while (s.phase === 'space' && t < 90 && !(p.kind === 'fuel' && s.ship.fuel > 90)) {
        run(s, 0.5)
        t += 0.5
      }
      expect(t, p.id).toBeLessThan(60)
      expect(s.ship.hull, p.id).toBe(100)
      if (p.kind !== 'fuel') expect(s.at).toBe(p.id)
    }
    expect(rocks.length).toBeGreaterThan(80)
  })
  it('only lets the captain hand over the helm', () => {
    const s = crew(['quill', 'gamory'])
    s.action('p1', { type: 'helm', id: 'p1', key: '', n: 0 })
    expect(s.mayFly('p1')).toBe(false)
    s.action('p0', { type: 'helm', id: 'p1', key: '', n: 0 })
    expect(s.mayFly('p1')).toBe(true)
    s.action('p1', { type: 'course', id: 'frost', key: '', n: 0 })
    expect(s.ship.dest).toBe('moss')
  })
  it('steers from the helm', () => {
    const s = crew()
    put(s.mate('p0')!, 0, 1.2, -6.2)
    hold(s, 'p0', bit.use, 0.1, { yaw: 0 })
    expect(s.ship.pilot).toBe('p0')
    const yaw = s.ship.yaw
    hold(s, 'p0', bit.run, 2, { yaw: 0.4, mz: 1 })
    expect(s.ship.yaw).toBeGreaterThan(yaw + 0.5)
    expect(s.ship.speed).toBeGreaterThan(40)
  })
  it('leaves people behind and charges only for station revival', () => {
    const s = crew(['quill', 'root'])
    touch(s, 'moss')
    put(s.mate('p1')!, 30, 0, 0)
    s.launch()
    run(s, rules.launch + 0.2)
    expect(s.phase).toBe('space')
    const fallen = s.mate('p1')!
    expect(fallen.body.lock).toBe(Lock.dead)
    expect(fallen.recovery).toBe('lost')
    expect(s.credits).toBe(60)
    const revive = () => s.action('p0', { type: 'revive', id: 'p1', key: '', n: 0 })
    revive()
    expect(fallen.body.lock).toBe(Lock.dead)
    touch(s, 'halo')
    const q = s.level.spots.find((q) => q.id === 'store')!
    s.credits = 100
    revive()
    expect(fallen.body.lock).toBe(Lock.dead)
    put(s.mate('p0')!, q.x, q.y, q.z)
    s.credits = 66
    revive()
    expect(fallen.body.lock).toBe(Lock.dead)
    s.credits = 100
    revive()
    revive()
    expect(s.credits).toBe(33)
    expect(fallen.body.lock).toBe(Lock.free)
    expect(inShip(fallen.body)).toBe(true)
    expect(s.cycles).toBe(2)
  })
})
describe('loot and quota', () => {
  it('carries loot home, sells it and pays the quota once', () => {
    const s = crew(['quill'])
    touch(s, 'moss')
    const m = s.mate('p0')!
    put(m, 0, 0, 14)
    const q = s.spawnLoot('idol', { x: 0, y: 0, z: 15.4 })
    run(s, 0.4)
    hold(s, 'p0', bit.use, 0.1, { yaw: Math.PI, pitch: -0.6 })
    expect(m.bag.map((o) => o.id)).toContain(q.id)
    put(m, 2, 1.2, 3.8)
    hold(s, 'p0', 0, 0.1)
    hold(s, 'p0', bit.use, 0.1, { yaw: -Math.PI / 2, pitch: -0.5 })
    expect(s.cargo.length).toBe(1)
    s.launch()
    run(s, rules.launch + 0.2)
    expect(s.cargo.length).toBe(1)
    s.cargo[0].value = s.quota + 10
    touch(s, 'halo')
    s.sell(m)
    expect(s.over?.win).toBe(true)
    expect(s.sold).toBe(s.quota + 10)
  })
  it('fails after the last cycle when the quota is short', () => {
    const s = crew()
    s.cycles = 0
    expect(s.canLand('moss')).not.toBe('')
    touch(s, 'halo')
    s.launch()
    run(s, rules.launch + 0.2)
    expect(s.over?.win).toBe(false)
  })
  it('stocks every danger world with enough value to pay the first quota', () => {
    for (const p of places.filter((q) => q.kind === 'danger')) {
      let sum = 0
      for (let seed = 1; seed < 9; seed++) {
        const s = crew(['quill'], 5, seed)
        touch(s, p.id)
        const hidden = s.stash.reduce((a, q) => a + (q && q !== 'nest' ? q.value : 0), 0),
          open = s.items.filter((q) => q.value && q.kind !== 'bounty')
        sum += (hidden + open.reduce((a, q) => a + q.value, 0)) / 8
        // Scarce: next to nothing in sight, and most places are empty.
        expect(open.length, p.id + seed).toBeLessThan(3)
        expect(
          s.stash.filter((q) => q && q !== 'nest').length / s.level.caches.length,
          p.id + seed,
        ).toBeLessThan(0.55)
      }
      expect(sum, p.id).toBeGreaterThan(300)
    }
  })
})
describe('danger', () => {
  it('knocks down, revives and bleeds out', () => {
    const s = crew(['quill', 'daxer'])
    touch(s, 'moss')
    s.mobs = []
    const [a, b] = s.crew
    put(a, 0, 0, 14)
    put(b, 0, 0, 15.4)
    s.hurt(a, 999, b.body, 'brute')
    expect(a.body.lock).toBe(Lock.down)
    hold(s, 'p1', bit.use, 2.8, { yaw: 0, pitch: -0.6 })
    expect(a.body.lock).toBe(Lock.free)
    s.hurt(a, 999, b.body, 'brute')
    run(s, rules.bleed + 0.5)
    expect(a.body.lock).toBe(Lock.dead)
    expect(a.recovery).toBe('field')
  })
  it('counts a rescue hold against the 30 seconds, even if the helper acts first', () => {
    const s = crew(['quill', 'daxer'])
    touch(s, 'moss')
    s.mobs = []
    const [helper, down] = s.crew
    put(down, 0, 0, 14)
    put(helper, 0, 0, 15.4)
    s.hurt(down, 999, helper.body, 'brute')
    expect(down.bleed).toBe(30)
    run(s, 28)
    hold(s, helper.id, bit.use, 119 / 60, { yaw: 0, pitch: -0.6 })
    expect(helper.hold).toBe('revive:' + down.id)
    expect(down.body.lock).toBe(Lock.down)
    expect(s.view(down.id).crew[1].bleed).toBeGreaterThan(0)
    hold(s, helper.id, bit.use, dt, { yaw: 0, pitch: -0.6 })
    expect(down.body.lock).toBe(Lock.dead)
    expect(down.recovery).toBe('field')
    expect(helper.hold).toBe('')
    expect(helper.revives).toBe(0)
    hold(s, helper.id, bit.use, 1, { yaw: 0, pitch: -0.6 })
    expect(helper.dragging).toBe('')
  })
  it('preserves the full crawl window when alone before towing the pilot to Halo', () => {
    const s = crew()
    touch(s, 'moss')
    s.mobs = []
    const a = s.crew[0]
    put(a, 0, 0, 14)
    s.hurt(a, 999, a.body, 'brute')
    run(s, 29)
    expect(s.phase).toBe('ground')
    expect(a.body.lock).toBe(Lock.down)
    run(s, 1)
    expect(a.body.lock).toBe(Lock.dead)
    run(s, 4.4 + rules.launch + rules.landing)
    expect(s.at).toBe('halo')
    expect(a.body.lock).toBe(Lock.free)
    expect(s.view(a.id).rescueDebt).toBe(7)
  })
  it('keeps the timer running after crawling aboard and prevents changing heroes to escape it', () => {
    const s = crew(['quill', 'root'])
    touch(s, 'moss')
    const [a, b] = s.crew
    s.hurt(a, 999, b.body, 'brute')
    s.launch()
    run(s, rules.launch + 0.5)
    expect(s.phase).toBe('space')
    s.setHero(a, 'daxer')
    expect(a.body.lock).toBe(Lock.down)
    expect(a.hp).toBe(0)
    expect(a.bleed).toBeCloseTo(30 - rules.launch - 0.5)
    run(s, 30 - rules.launch - 0.5)
    expect(a.body.lock).toBe(Lock.dead)
    expect(a.recovery).toBe('aboard')
  })
  it('never offers or accepts station revival for chasm victims, including on an emergency tow', () => {
    const s = crew(['quill', 'root'])
    touch(s, 'moss')
    const [a, b] = s.crew
    s.fallIntoChasm(a)
    expect(a.body.lock).toBe(Lock.dead)
    expect(a.recovery).toBe('abyss')
    expect(a.bleed).toBe(0)
    put(b, 0, 0, 14)
    s.die(b)
    run(s, 4.4 + rules.launch + rules.landing)
    expect(s.at).toBe('halo')
    expect(b.body.lock).toBe(Lock.free)
    expect(s.view(b.id).rescueDebt).toBe(7)
    expect(s.view(b.id).crew.filter(canReviveAtStation)).toHaveLength(0)
    const store = s.level.spots.find((q) => q.id === 'store')!
    put(b, store.x, store.y, store.z)
    s.credits = 100
    s.action(b.id, { type: 'revive', id: a.id, key: '', n: 0 })
    expect(s.credits).toBe(100)
    expect(a.body.lock).toBe(Lock.dead)
    expect(a.recovery).toBe('abyss')
  })
  it('keeps the countdown and death penalties when a player leaves and rejoins the same run', () => {
    const s = crew(['quill', 'daxer', 'root'])
    touch(s, 'moss')
    s.mobs = []
    const [a, b] = s.crew
    put(a, 0, 0, 14)
    s.hurt(a, 999, b.body, 'brute')
    s.fallIntoChasm(b)
    s.leave(a.id)
    s.leave(b.id)
    run(s, 10)
    s.join(a.id, a.name)
    s.join(b.id, b.name)
    expect(s.mate(a.id)!.body.lock).toBe(Lock.down)
    expect(s.mate(a.id)!.bleed).toBeCloseTo(20)
    expect(s.mate(b.id)!.body.lock).toBe(Lock.dead)
    expect(s.mate(b.id)!.recovery).toBe('abyss')
    s.leave(a.id)
    run(s, 21)
    s.join(a.id, a.name)
    expect(s.mate(a.id)!.body.lock).toBe(Lock.dead)
    expect(s.mate(a.id)!.recovery).toBe('field')
    s.leave(a.id)
    s.launch()
    run(s, rules.launch + 0.2)
    s.join(a.id, a.name)
    expect(s.mate(a.id)!.recovery).toBe('lost')
  })
  it('allows an AI crewmate to complete a rescue after launch', () => {
    const s = crew(['quill'], 2)
    touch(s, 'moss')
    const a = s.mate('p0')!,
      helper = s.crew.find((q) => q.bot)!
    s.launch()
    run(s, rules.launch - 0.2)
    put(a, 0, 1.2, 3)
    put(helper, 0, 1.2, 4.4)
    a.body.lock = Lock.down
    a.hp = 0
    a.bleed = rules.bleed
    run(s, 5)
    expect(s.phase).toBe('space')
    expect(a.body.lock).toBe(Lock.free)
    expect(helper.revives).toBe(1)
  })
  it('ends a run if a chasm takes the last pilot and the body in tow, even with bots aboard', () => {
    const s = crew(['quill', 'root'], 3)
    touch(s, 'moss')
    const a = s.mate('p0')!,
      b = s.mate('p1')!
    put(a, 0, 0, 14)
    s.die(a)
    b.dragging = a.id
    s.fallIntoChasm(b)
    s.tick(dt)
    expect(a.recovery).toBe('abyss')
    expect(b.recovery).toBe('abyss')
    expect(b.dragging).toBe('')
    expect(s.over?.win).toBe(false)
    expect(s.over?.title).toContain('chasm')
  })
  it('blocks a dead captain, hands off command, lets a friend tow and release the body and revives free only on station', () => {
    const s = crew(['quill', 'root'])
    touch(s, 'moss')
    s.mobs = []
    const [a, b] = s.crew
    const ship = { ...b.body }
    put(a, 0, 0, 14)
    put(b, 0, 0, 15.4)
    s.die(a)
    expect(s.captain).toBe(b.id)
    const act = (c: Mate, type: string) => s.action(c.id, { type, id: a.id, key: '', n: 0 })
    act(a, 'light')
    act(a, 'ping')
    hold(s, a.id, bit.use | bit.skill, 0.2, { mz: 1 })
    expect(a.light).toBe(false)
    expect(a.body.z).toBe(14)
    const grab = () => hold(s, b.id, bit.use, 0.55, { yaw: 0, pitch: -0.6 })
    grab()
    expect(b.dragging).toBe(a.id)
    expect(b.body.busy).toBe(true)
    act(b, 'drop')
    expect(b.dragging).toBe('')
    hold(s, b.id, 0, 0.1)
    grab()
    expect(b.dragging).toBe(a.id)
    put(b, ship.x, ship.y, ship.z)
    s.tick(dt)
    expect(a.recovery).toBe('aboard')
    expect(b.body.busy).toBe(false)
    expect(inShip(a.body)).toBe(true)
    s.launch()
    run(s, rules.launch + 0.2)
    expect(a.body.lock).toBe(Lock.dead)
    touch(s, 'halo')
    expect(a.body.lock).toBe(Lock.dead)
    const spot = s.level.spots.find((q) => q.id === 'store')!
    put(b, spot.x, spot.y, spot.z)
    s.credits = 0
    act(b, 'revive')
    expect(a.body.lock).toBe(Lock.free)
    expect(s.credits).toBe(0)
    expect(b.revives).toBe(1)
  })
  it('tows a wiped solo crew to Halo and bills the full price without stranding the pilot', () => {
    const s = crew()
    touch(s, 'moss')
    const a = s.crew[0]
    put(a, 30, 0, 0)
    s.die(a)
    run(s, 4.4 + rules.launch + rules.landing)
    expect(s.at).toBe('halo')
    expect(s.phase).toBe('ground')
    expect(a.body.lock).toBe(Lock.free)
    expect(s.credits).toBe(0)
    expect(s.view(a.id).rescueDebt).toBe(7)
  })
  it('only drains a lit torch and charges it when aboard', () => {
    const s = crew()
    touch(s, 'halo')
    const a = s.crew[0],
      ship = { ...a.body }
    put(a, 0, 0, 15)
    const toggle = () => s.action(a.id, { type: 'light', key: '', id: '', n: 0 })
    a.battery = 0.5
    toggle()
    run(s, 1)
    expect(a.battery).toBe(0.5)
    toggle()
    expect(a.flashedAt).toBe(s.time)
    run(s, 1)
    expect(a.battery).toBe(0)
    expect(a.light).toBe(false)
    toggle()
    expect(a.light).toBe(false)
    put(a, ship.x, ship.y, ship.z)
    run(s, rules.chargeTime / 2)
    expect(a.battery).toBeCloseTo(rules.battery / 2)
    run(s, rules.chargeTime)
    expect(a.battery).toBe(rules.battery)
  })
  it('freezes a Blinker only while somebody watches', () => {
    const s = crew(['quill'])
    touch(s, 'moss')
    s.mobs = []
    const m = s.mate('p0')!
    put(m, 0, 0, 14)
    const k = s.addMob('stalker', { x: 0, y: 0, z: 26 })!
    hold(s, 'p0', 0, 1, { yaw: Math.PI, pitch: 0 })
    expect(Math.abs(k.z - 26)).toBeLessThan(0.6)
    hold(s, 'p0', 0, 1, { yaw: 0, pitch: 0 })
    expect(k.z).toBeLessThan(21)
  })
  it('Listeners ignore crouching and hunt runners', () => {
    const near = (bits: number) => {
      const s = crew(['quill'])
      touch(s, 'moss')
      s.mobs = []
      put(s.mate('p0')!, -3, 0, 14)
      const k = s.addMob('listener', { x: 4, y: 0, z: 21 })!
      hold(s, 'p0', bits, 1.2, { yaw: -Math.PI / 2, mz: 1 })
      return k.goal && k.state !== 'walk' && k.state !== 'idle'
    }
    expect(near(bit.run)).toBeTruthy()
    expect(near(bit.crouch)).toBeFalsy()
  })
  it('a Snare holds until it is hurt', () => {
    const s = crew(['quill', 'gamory'])
    touch(s, 'moss')
    s.mobs = []
    const r = s.level.rooms[1],
      a = s.mate('p0')!
    put(a, r.x + 1.6, 0, r.z)
    const k = s.addMob('lurker', { x: r.x + 1.6, y: r.tall, z: r.z })!
    run(s, 0.3)
    expect(a.body.lock).toBe(Lock.held)
    s.damage(k, 999, s.mate('p1')!)
    run(s, 0.1)
    expect(a.body.lock).toBe(Lock.free)
  })
  it('taunt pulls creatures onto Daxer', () => {
    const s = crew(['daxer', 'root'])
    touch(s, 'moss')
    s.mobs = []
    put(s.mate('p0')!, -6, 0, 14)
    put(s.mate('p1')!, 3, 0, 18)
    const k = s.addMob('skitter', { x: 3, y: 0, z: 23 })!
    run(s, 0.4)
    expect(k.target).toBe('p1')
    s.mate('p0')!.taunt = 5
    run(s, 0.4)
    expect(k.target).toBe('p0')
  })
})
describe('workshop', () => {
  it('only Rocky builds, at the bench, with enough material', () => {
    const s = crew(['quill', 'rocky', 'root'])
    s.alloy = 20
    s.credits = 128
    s.crystal = 9
    const act = (id: string, type: string, a: string, key = '') => s.action(id, { type, id: a, key, n: 0 })
    put(s.mate('p0')!, -1.8, 1.2, 1.2)
    act('p0', 'arm', 'blasters', 'p0')
    act('p0', 'tune', 'p0')
    expect(s.mate('p0')!.levels.blasters).toBe(1)
    put(s.mate('p1')!, 0, 1.2, -7)
    act('p1', 'tune', 'p0')
    expect(s.mate('p0')!.levels.blasters).toBe(1)
    put(s.mate('p1')!, -1.8, 1.2, 1.2)
    act('p1', 'tune', 'p0')
    expect(s.mate('p0')!.levels.blasters).toBe(2)
    act('p1', 'craft', 'arc', 'p2')
    expect(s.mate('p2')!.body.weapon).toBe('none')
    act('p1', 'craft', 'medkit', 'p2')
    expect(s.mate('p2')!.bag[0].kind).toBe('medkit')
    expect(s.alloy).toBe(14)
  })
})
describe('robustness', () => {
  it('survives garbage, leaving and rejoining', () => {
    const s = crew(['quill', 'rocky'], 5)
    touch(s, 'cinder')
    const types = [
      'move',
      'hero',
      'slot',
      'item',
      'drop',
      'light',
      'ping',
      'course',
      'helm',
      'land',
      'craft',
      'tune',
      'yard',
      'buy',
      'remote',
      'nope',
    ]
    for (const type of types)
      for (const n of [NaN, -1, 0, 1e4, 1.5])
        for (const id of ['', '__proto__', 'p0', 'door', 'decoy', 'lights'])
          s.action('p0', { type, id, key: 'x,NaN,1', n })
    run(s, 1)
    s.leave('p0')
    run(s, 1)
    s.join('p0', 'Back')
    run(s, 1)
    expect(s.crew.length).toBe(5)
    s.leave('p0')
    s.leave('p1')
    expect(() => run(s, 1)).not.toThrow()
  })
  it('AI crews follow a player inside, haul loot and stay fast', () => {
    const s = crew(['quill'], 5, 9)
    touch(s, 'moss')
    const m = s.mate('p0')!
    m.hp = 1e9
    const start = s.items.filter((q) => q.value).length
    // Cross the entrance threshold first. The rest of the crew still needs to
    // run the longer surface approach and search the larger side rooms.
    put(m, s.level.gates[0].in.x, 0, s.level.gates[0].in.z)
    let worst = 0
    const began = performance.now()
    let ticks = 0
    for (let n = 1; n < Math.min(7, s.level.rooms.length); n++) {
      const r = s.level.rooms[n]
      put(m, r.x + 2, 0, r.z)
      for (let i = 0; i < 60 * 9; i++) {
        const t = performance.now()
        s.tick(dt)
        m.hp = 1e9
        if (m.body.lock === Lock.down) m.body.lock = Lock.free
        worst = Math.max(worst, performance.now() - t)
        ticks++
      }
    }
    const average = (performance.now() - began) / ticks
    const near = s.crew.filter((c) => c.bot && isInside(c.body.x)).length
    expect(near).toBeGreaterThan(1)
    expect(s.searched.filter(Boolean).length).toBeGreaterThan(2)
    const got = s.crew.reduce((a, c) => a + c.bag.length, 0)
    expect(got + start - s.items.filter((q) => q.value).length).toBeGreaterThan(1)
    expect(average).toBeLessThan(2)
    expect(roomAt(s.level, inside, 0)).toBeGreaterThanOrEqual(-1)
    expect(JSON.stringify(s.view('p0')).length).toBeLessThan(22000)
  })
  it('has a valid manifest', () => {
    expect(manifest.validate(manifest.defaults)).toBe(true)
    expect(manifest.limits(manifest.defaults)).toEqual([1, 8])
  })
  it('lets the crew find a way around the cabin furniture in open space', () => {
    const s = crew()
    const way = s.nav.toward({ x: 0, y: 1.2, z: 2 }, { x: 0, y: 1.2, z: -5.9 }, 0)
    expect(way && Number.isFinite(way.far)).toBe(true)
  })
  it('keeps the visited world the same when the crew size changes', () => {
    const s = crew(['quill'])
    touch(s, 'moss')
    const size = s.view('p0').size
    for (let i = 1; i < 6; i++) s.join('p' + i, 'P' + i)
    expect(s.view('p0').size).toBe(size)
  })
  it('gets every AI crewmate out of the ship and next to the player', () => {
    const s = crew(['quill'], 5)
    touch(s, 'moss')
    put(s.mate('p0')!, 1, 0, 17)
    run(s, 9)
    for (const c of s.crew.filter((q) => q.bot))
      expect(Math.hypot(c.body.x - 1, c.body.z - 17), c.name).toBeLessThan(9)
  })
})

describe('expedition loadouts', () => {
  it('starts all five heroes unarmed, including AI, with no offensive ability bypass', () => {
    const s = crew(['quill'], 5)
    for (const c of s.crew) {
      expect(c.body.weapon).toBe('none')
      expect(c.levels).toEqual({})
    }
    const p = s.mate('p0')!
    step(p.body, { mx: 0, mz: 0, yaw: 0, pitch: 0, bits: bit.fire | bit.skill }, dt, s.level.ground)
    expect(p.body.shots + p.body.casts).toBe(0)
    p.body.lock = Lock.held
    step(p.body, { mx: 0, mz: 0, yaw: 0, pitch: 0, bits: bit.fire }, dt, s.level.ground)
    expect(p.body.shots).toBe(1)
  })
  it('requires bench access and credits, supports any hero and switches owned gear for free', () => {
    const s = crew(['root', 'rocky'], 3)
    const me = s.mate('p0')!,
      bot = s.crew.find((c) => c.bot)!
    const buy = (weapon: string, key = me.id) => s.action(me.id, { type: 'arm', id: weapon, key, n: 0 })
    put(me, 0, 1.2, -7)
    buy('blasters')
    expect(me.body.weapon).toBe('none')
    put(me, -1.8, 1.2, 1.2)
    buy('blasters', 'p1')
    buy('bogus')
    expect(s.credits).toBe(60)
    buy('blasters')
    expect(me.body.weapon).toBe('none')
    s.credits = 262
    buy('blasters')
    buy('blasters')
    expect(me.body.weapon).toBe('blasters')
    expect(s.credits).toBe(134)
    buy('arc')
    expect(me.body.weapon).toBe('blasters')
    buy('knife')
    expect(me.body.weapon).toBe('knife')
    buy('blasters')
    expect(s.credits).toBe(80)
    buy('zapper', bot.id)
    expect(bot.body.weapon).toBe('zapper')
    expect(s.credits).toBe(4)
    s.setHero(me, 'gamory')
    expect(me.body.weapon).toBe('blasters')
    expect(s.view(me.id).crew.find((c) => c.id === me.id)?.owned).toEqual(['blasters', 'knife'])
  })
  it('only the captain at the Halo shipyard can swap hulls, preserving paint and guns', () => {
    const s = crew(['quill', 'gamory'])
    const select = (id: string, n: number) => s.action(id, { type: 'outfit', id: 'frame', key: '', n })
    select('p0', 1)
    expect(s.ship.frame).toBe(0)
    s.ship.paint = 1
    s.ship.guns[1] = 2
    touch(s, 'halo')
    select('p0', 1)
    expect(s.ship.frame).toBe(0)
    const q = s.level.spots.find((p) => p.id === 'yard')!
    for (const c of s.crew) put(c, q.x, q.y, q.z)
    select('p1', 1)
    expect(s.ship.frame).toBe(0)
    select('p0', 2)
    expect(s.ship.frame).toBe(2)
    expect(s.ship.paint).toBe(1)
    expect(s.ship.guns[1]).toBe(2)
  })
})

describe('field suits and salvage', () => {
  it('keeps AI identities distinct and broadcasts an emote until the player moves', () => {
    const s = crew(['tech', 'tech'], 5)
    expect(new Set(s.crew.map((c) => c.name)).size).toBe(5)
    const gesture = () => s.view('p1').crew.find((c) => c.id === 'p0')?.gesture
    s.action('p0', { type: 'emote', id: 'salute', n: 0, key: '' })
    expect(gesture()).toBe('salute')
    hold(s, 'p0', 0, 0.1, { mz: 1 })
    expect(gesture()).toBeUndefined()
  })
  it('provides aid, replenishes packs and restores the scout’s sprint', () => {
    const s = crew(['tech', 'medic', 'scout'])
    touch(s, 'moss')
    const [t, m, r] = s.crew
    for (const [i, c] of s.crew.entries()) put(c, i - 1, 1.2, 2)
    t.hp = 10
    m.body.weapon = 'blasters'
    m.body.cells = 1
    r.body.stamina = 0.1
    hold(s, 'p1', bit.skill, 0.05)
    expect(t.hp).toBeCloseTo(34 + 12 * 0.05)
    hold(s, 'p0', bit.skill, 0.05)
    expect(m.body.cells).toBe(14)
    hold(s, 'p2', bit.skill, 0.05)
    expect(r.body.stamina).toBe(1)
  })
  it('steers Quiller’s boost horizontally with held movement and jump', () => {
    const s = crew(['quill'])
    touch(s, 'moss')
    const m = s.crew[0]
    put(m, 15, 5, 6)
    m.body.ground = true
    hold(s, 'p0', bit.jump, 0.2, { mz: 1, yaw: Math.PI / 2 })
    expect(m.body.vx).toBeLessThan(-7)
    expect(m.body.y).toBeGreaterThan(5)
    expect(m.body.boost).toBeLessThan(1)
  })
  it('only reveals nearby cache values to the scanning player, with a cooldown', () => {
    const s = crew(['medic', 'tech'])
    touch(s, 'moss')
    const q = s.level.caches[0]
    put(s.crew[0], q.x, q.y, q.z)
    s.stash[0] = { kind: 'orb', id: 99, value: 67 }
    s.stash[1] = 'nest'
    const scan = () => s.action('p0', { type: 'scan', key: '', id: '', n: 0 })
    expect(s.view('p0').me?.readings).toEqual([])
    scan()
    const hits = s.view('p0').me!.readings
    expect(hits).toContainEqual({ kind: 'orb', n: 0, value: 67 })
    expect(hits.some((q) => q.n === 1)).toBe(false)
    expect(s.view('p1').me!.readings).toEqual([])
    s.time += 4.5
    scan()
    expect(s.view('p0').me?.readings).toEqual([])
    s.time += 2
    scan()
    expect(s.view('p0').me?.readings).toEqual(hits)
  })
  it('finds clubs inside, picks one up with E, and warns when armor stops a hit', () => {
    const s = crew(['tech'])
    touch(s, 'moss')
    const c = s.crew[0],
      b = c.body
    const stick = s.items.find((q) => q.kind === 'stick')!
    expect(isInside(stick.x)).toBe(true)
    expect(isInside(s.items.find((q) => q.kind === 'bat')!.x)).toBe(true)
    put(c, stick.x, stick.y, stick.z + 1.1)
    hold(s, c.id, bit.use, 0.1, { yaw: 0, pitch: -0.76 })
    expect(b.weapon).toBe('stick')
    expect(s.items).not.toContain(stick)
    const at = { x: b.x, y: b.y, z: b.z - 1 }
    const heavy = s.addMob('brute', at)!,
      small = s.addMob('skitter', at)!
    const hp = heavy.hp,
      health = small.hp
    b.weapon = 'bat'
    s.attack(c)
    expect(heavy.hp).toBe(hp)
    expect(small.hp).toBeLessThan(health)
    expect(s.view(c.id).me?.resisted).toBe(true)
  })
})
