import { describe, expect, it } from 'vitest'
import { caches, items, rules } from './data'
import { isInside } from './ground'
import { beast } from './mobs'
import { Sim, type Mate } from './sim'
import { bit, Lock, pack, step, eyeOf, skillKey } from './walk'
import { newGiant, stepGiant } from './haunt'

const dt = 1 / 60
const heard = new Set<string>() // every event of the current match
const run = (s: Sim, t: number, each?: () => void) => {
  for (let i = 0; i < t * 60; i++) {
    s.tick(dt)
    each?.()
  }
}
function start(danger: string, bots = 0, seed = 5) {
  const s = new Sim(seed, { danger, crew: bots, contract: 1 }, () => 'p0')
  s.join('p0', 'A')
  s.setHero(s.mate('p0')!, 'quill')
  s.phase = 'space'
  Object.assign(s.ship, { x: 0, y: 260, z: 700, speed: 40, throttle: 0.5, auto: false })
  heard.clear()
  const event = s.event.bind(s)
  s.event = (k, ...rest) => {
    heard.add(k)
    event(k, ...rest)
  }
  return s
}
function land(s: Sim, id = 'moss') {
  s.canLand = () => ''
  s.land(id)
  run(s, rules.landing + 0.1)
  expect(s.phase).toBe('ground')
  s.mobs = []
}
const put = (m: Mate, x: number, y: number, z: number) =>
  Object.assign(m.body, { x, y, z, vx: 0, vy: 0, vz: 0 })
const cargo = (s: Sim) => s.items.filter((q) => q.kind === 'idol').length

describe('pirates', () => {
  it('lets a non-pilot take the belly gun and actually hit a pirate while another player flies', () => {
    const s = start('hard')
    s.join('p1', 'B')
    const a = s.mate('p0')!,
      b = s.mate('p1')!
    a.body.lock = Lock.seat
    s.ship.pilot = a.id
    for (const [id, n, key] of [
      ['frame', 2, ''],
      ['paint', 4, ''],
      ['gun', 2, '2'],
    ] as const) {
      s.action(b.id, { type: 'outfit', id, n, key })
      expect(s.ship).toMatchObject({ frame: 0, paint: 0, guns: [0, 0, 0] })
    }
    s.action(a.id, { type: 'outfit', id: 'frame', key: '', n: 1 })
    s.action(a.id, { type: 'outfit', id: 'paint', key: '', n: 4 })
    s.action(a.id, { type: 'outfit', id: 'gun', key: '2', n: 2 })
    s.action(a.id, { type: 'outfit', id: 'gun', key: '3', n: 0 })
    s.action(a.id, { type: 'outfit', id: 'frame', key: '', n: 9 })
    expect(s.view(b.id).ship).toMatchObject({ frame: 0, paint: 4, guns: [0, 0, 2] })
    s.pirates.due = 0
    run(s, 6)
    const raid = s.pirates.raid!,
      foe = raid.foes[0]
    s.action(a.id, { type: 'outfit', id: 'gun', key: '2', n: 0 })
    s.action(a.id, { type: 'station', id: '', key: '', n: 2 })
    s.action(b.id, { type: 'station', id: '', key: '', n: 2 })
    expect(a.body.post).toBe(0)
    expect(b.body.post).toBe(2)
    expect(s.ship.pilot).toBe(a.id)
    Object.assign(s.ship, { speed: 0, throttle: 0, pitch: 0, yaw: 0, roll: 0 })
    Object.assign(foe, { state: 'close', x: s.ship.x, y: s.ship.y - 0.7, z: s.ship.z - 7, speed: 0 })
    const hp = foe.hp
    s.action(b.id, {
      type: 'move',
      key: pack(1, { mx: 0, mz: 0, pitch: 0, yaw: 0, bits: bit.fire }),
      id: '',
      n: 0,
    })
    s.tick(dt)
    expect(foe.hp).toBe(hp - 34)
    expect(s.pirates.heat[2]).toBeCloseTo(0.31)
    expect(s.pirates.heat[0]).toBe(0)
  })
  it('offers turret practice on ordinary contracts and prevents seat stealing', () => {
    const s = start('normal')
    s.join('p1', 'B')
    const take = (id: string) => s.action(id, { type: 'station', n: 1, key: '', id: '' })
    s.mate('p1')!.body.busy = true
    take('p1')
    expect(s.mate('p1')!.body.lock).toBe(Lock.free)
    s.mate('p1')!.body.busy = false
    take('p0')
    take('p1')
    expect(s.mate('p0')!.body.post).toBe(1)
    expect(s.mate('p1')!.body.lock).toBe(Lock.free)
  })
  it('ambush only in hardcore, and only during flight', () => {
    for (const danger of ['easy', 'normal', 'hard']) {
      const s = start(danger)
      s.pirates.due = 1
      run(s, 3)
      expect(!!s.pirates.raid).toBe(danger === 'hard')
    }
    const s = start('hard')
    land(s)
    s.pirates.due = 0
    run(s, 5)
    expect(s.pirates.raid).toBeUndefined()
    // A crew that lands leaves the fight behind.
    const q = start('hard')
    q.pirates.due = 0
    run(q, 8)
    expect(q.pirates.raid?.foes.length).toBeGreaterThan(0)
    land(q)
    expect(q.pirates.raid).toBeUndefined()
  })
  it('rob the hold through a clamp and drop the loot when they die', () => {
    const s = start('hard')
    for (let i = 0; i < 6; i++) s.spawnLoot('idol', { x: 1.5 + i * 0.2, y: 1.8, z: 4 })
    s.pirates.due = 0
    run(s, 6)
    const r = s.pirates.raid!,
      thief = r.foes[0]
    r.foes.length = 1
    thief.kind = 'skiff'
    thief.state = 'latch'
    r.clamp = { foe: thief.id, hp: 75, strain: 0, next: 0.5 }
    run(s, 1)
    expect(heard).toContain('rob')
    expect(thief.hold.length).toBe(1)
    expect(cargo(s)).toBe(5)
    s.pirates.wound(thief, 9999, s.mate('p0'))
    expect(r.clamp).toBeUndefined()
    expect(r.pods.some((p) => p.item?.kind === 'idol')).toBe(true)
    // The tractor beam takes a pod that comes close.
    run(s, 12, () =>
      r.pods.forEach((p) =>
        Object.assign(p, { x: s.ship.x, y: s.ship.y + 2, z: s.ship.z, vx: 0, vy: 0, vz: 0 }),
      ),
    )
    expect(cargo(s)).toBe(6)
  })
  it('lets a gunner shoot, overheats and refuses a taken seat', () => {
    const s = start('hard')
    s.join('p1', 'B')
    s.phase = 'space'
    const [a, b] = [s.mate('p0')!, s.mate('p1')!]
    put(a, -2.2, 1.2, -1.2)
    put(b, -2.2, 1.2, -0.6)
    let n = 0
    const press = (id: string, x: number, bits: number) =>
      s.action(id, {
        type: 'move',
        id: '',
        n: 0,
        key: pack(++n, { mx: 0, mz: 0, yaw: Math.PI / 2, pitch: -0.2, bits: x ? bits : 0 }),
      })
    for (const id of ['p0', 'p1'])
      for (let i = 0; i < 40; i++) {
        press(id, i % 2, bit.use)
        s.tick(dt)
        if (s.mate(id)!.body.lock === Lock.seat) break
      }
    expect(a.body.lock).toBe(Lock.seat)
    expect(a.body.post).toBe(1)
    for (let i = 0; i < 600; i++) {
      press('p0', 1, bit.fire)
      s.tick(dt)
    }
    expect(heard).toContain('hot')
    expect(s.pirates.heat[1]).toBeLessThanOrEqual(1.2)
    expect(b.body.lock).not.toBe(Lock.seat)
  })
})

describe('scarce loot', () => {
  it('hides most value in containers that can be reached, and leaves many empty', () => {
    for (const id of ['moss', 'frost', 'cinder']) {
      let empty = 0,
        total = 0
      for (let seed = 1; seed < 7; seed++) {
        const s = start('normal', 0, seed)
        land(s, id)
        const lv = s.level,
          open = s.items.filter((q) => isInside(q.x) && q.kind !== 'bounty' && q.value > 0)
        expect(open.length).toBeLessThanOrEqual(2)
        empty += lv.caches.filter((_, i) => !s.stash[i]).length
        total += lv.caches.length
        // There is room to stand in front of each container.
        for (const q of lv.caches.filter((c) => c.room > 0)) {
          const p = { x: q.x + Math.sin(q.yaw) * 1.1, y: q.y, z: q.z + Math.cos(q.yaw) * 1.1 }
          expect(lv.ground.hit(p.x, p.y, p.z, 0.3, 1)).toBeUndefined()
          expect(caches[q.kind].hold).toBeGreaterThan(1)
        }
      }
      expect(empty / total).toBeGreaterThan(0.35)
    }
  })
  it('takes time to search, makes noise and gives each container once', () => {
    const s = start('normal')
    land(s)
    const n = s.level.caches.findIndex(
        (q, i) =>
          q.room > 0 && typeof s.stash[i] === 'object' && !items[(s.stash[i] as { kind: string }).kind].big,
      ),
      q = s.level.caches[n],
      me = s.mate('p0')!,
      kind = (s.stash[n] as { kind: string }).kind
    let seq = 0
    const stand = (t: number) => {
      for (let i = 0; i < t * 60; i++) {
        put(me, q.x + Math.sin(q.yaw) * 1.2, q.y, q.z + Math.cos(q.yaw) * 1.2)
        s.mobs = []
        s.action('p0', {
          type: 'move',
          id: '',
          n: 0,
          key: pack(++seq, { mx: 0, mz: 0, yaw: q.yaw, pitch: -0.25, bits: bit.use }),
        })
        s.tick(dt)
      }
    }
    stand(0.5)
    expect(s.searched[n]).toBe(0)
    stand(3)
    expect(s.searched[n]).toBe(1)
    expect([...me.bag, ...s.items].filter((i) => i.kind === kind).length).toBeGreaterThan(0)
    const count = me.bag.length + s.items.length
    stand(3)
    expect(me.bag.length + s.items.length).toBeLessThanOrEqual(count + 0)
  })
})

describe('the dark', () => {
  it('stares, fades completely, plants both feet close by and gives time to escape', () => {
    const s = start('normal')
    land(s)
    const me = s.mate('p0')!,
      g = s.level.ground
    s.day = rules.night + 3
    put(me, 25, g.height(25, 0), 0)
    const walker = newGiant(s, 400, 1)
    s.giants = [walker]
    const advance = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        s.time += dt
        stepGiant(s, walker, dt)
      }
    }
    const distance = () => Math.hypot(walker.x - me.body.x, walker.z - me.body.z)
    advance(5)
    expect(walker.mood).toBe('stare')
    expect(walker.opacity).toBe(1)
    expect(distance()).toBeCloseTo(34)
    advance(4)
    expect(walker.opacity).toBeLessThan(0.65)
    advance(2)
    expect(walker.opacity).toBe(0)
    advance(2)
    expect(walker.mood).toBe('loom')
    expect(distance()).toBeCloseTo(14.5)
    expect(heard).not.toContain('stomp')
    expect(heard).not.toContain('foot')
    expect(walker.feet.every((f) => Math.hypot(f.x, f.z - 3) > 17)).toBe(true)
    put(me, 0, 1.2, 1)
    advance(0.2)
    expect(walker.mood).toBe('roam')
    expect(walker.target).toBe('')
  })
  it('sends giants at dusk and lets them in at night, never before', () => {
    const s = start('normal')
    land(s)
    s.day = rules.dusk - 3
    run(s, 2, () => (s.mobs = []))
    expect(s.giants.length).toBe(0)
    run(s, 2, () => (s.mobs = []))
    expect(s.giants.length).toBeGreaterThan(0)
    expect(heard).toContain('dusk')
    const rim = s.level.ground.limit
    run(s, 20, () => (s.mobs = []))
    for (const g of s.giants) expect(Math.hypot(g.x, g.z)).toBeGreaterThan(rim)
    expect(s.mobs.some((m) => m.kind === 'moth')).toBe(false)
    s.day = rules.night - 0.5
    run(s, 1)
    expect(s.night).toBe(true)
  })
  it('keeps giants off safe worlds', () => {
    const s = start('hard')
    land(s, 'halo')
    s.day = rules.night + 5
    run(s, 5)
    expect(s.giants.length).toBe(0)
    expect(s.mobs.length).toBe(0)
  })
  const encounter = (world = 'moss', seed = 5) => {
    const s = start('normal', 0, seed)
    land(s, world)
    s.cutAt = s.gloamAt = Infinity
    const me = s.mate('p0')!,
      b = me.body
    const r = s.level.rooms.find((q) => q.level === 1 && q.type === 'hall')!
    put(me, r.x, r.y, r.z + 2)
    b.yaw = b.pitch = 0
    me.light = false
    const m = beast(900, 'shade', { x: r.x, y: r.y, z: r.z - 2 }, 1)
    s.mobs = [m]
    const gaze = () => {
      b.pitch = Math.atan2(2.3 - eyeOf(b), 4)
    }
    const flash = (who = me) => {
      const toggle = () => s.action(who.id, { type: 'light', id: '', key: '', n: 0 })
      if (who.light) toggle()
      toggle()
      run(s, 0.1)
    }
    heard.clear()
    return { s, me, m, b, gaze, flash }
  }
  it('watches silently, ignores a steady light, damage and taunts, then vanishes', () => {
    const { s, me, m, b } = encounter()
    me.light = true
    me.taunt = 4
    s.damage(m, 99999, me)
    expect(m.hp).toBe(m.max)
    run(s, 3)
    expect(m.state).toBe('lurk')
    b.yaw = Math.PI
    run(s, 5)
    expect(m).toMatchObject(m.home)
    expect(s.mobs).toContain(m)
    run(s, 1.4)
    expect(s.mobs).not.toContain(m)
    expect(me.kills).toBe(0)
    for (const event of ['wound', 'hiss', 'shriek', 'cry', 'die', 'hit', 'scare', 'lampout', 'banish'])
      expect(heard.has(event)).toBe(false)
  })
  it('pulls the person making eye contact to solid ground on the lowest level', () => {
    for (const world of ['moss', 'violet'])
      for (let seed = 1; seed <= 6; seed++) {
        const { s, b, gaze, me, m } = encounter(world, seed)
        const hp = me.hp
        gaze()
        run(s, 0.35)
        expect(m.state).toBe('wind')
        b.yaw = Math.PI
        run(s, 2.25)
        expect(s.mobs).not.toContain(m)
        expect(heard.has('banish')).toBe(true)
        const level = s.level.rooms[s.roomOf(b)].level
        expect(level).toBe(Math.max(...s.level.rooms.map((r) => r.level)))
        expect(b.y).toBeCloseTo(s.level.ground.elevation(b.x, b.z))
        expect(s.level.ground.hit(b.x, b.y, b.z, 0.36, 1.8)).toBeUndefined()
        expect(me.hp).toBeLessThan(hp)
        for (const event of ['hiss', 'shriek', 'cry', 'scare', 'swing']) expect(heard.has(event)).toBe(false)
      }
  })
  it('counts only fresh, aimed beams and allows another player to stop the attack', () => {
    const { s, b, me, m, gaze, flash } = encounter()
    b.yaw = Math.PI
    flash()
    expect(m.flashes).toBe(0)
    b.yaw = 0
    flash()
    run(s, 1.2)
    expect(m.flashes).toBe(0)
    gaze()
    run(s, 0.3)
    expect(m.state).toBe('wind')
    s.join('friend', 'Friend')
    const friend = s.mate('friend')!
    put(friend, b.x, b.y, b.z)
    friend.body.yaw = friend.body.pitch = 0
    friend.light = false
    flash()
    flash(friend)
    expect(m.flashes).toBe(2)
    expect(s.mobs).toContain(m)
    flash()
    run(s, 2)
    expect(s.mobs).not.toContain(m)
    expect(heard.has('banish')).toBe(false)
    expect(me.kills).toBe(0)
  })
  it('never locks eyes through walls or lets flat batteries repel the Gloam', () => {
    const { s, b, me, m, gaze, flash } = encounter()
    gaze()
    me.battery = 0
    flash()
    expect(m.flashes).toBe(0)
    s.level.ground.add({ x: b.x, y: b.y + 1.4, z: b.z - 2, w: 3, h: 3, d: 0.3, look: 'none' })
    run(s, 0.7)
    expect(m.state).toBe('lurk')
  })
  it('a blackout ends at the breaker', () => {
    const s = start('normal')
    land(s)
    s.power = false
    expect(s.level.rooms.every((_, i) => s.glow(i) < 0.4)).toBe(true)
    s.action('p0', { type: 'remote', id: 'lights', key: '', n: 0 })
    expect(s.lights).toBe(0)
  })
})

describe('weapon handling', () => {
  it('requires a deliberate Q press for Quiller and never re-arms on a packet gap', () => {
    const s = start('normal')
    land(s)
    const b = s.mate('p0')!.body
    expect(skillKey(b, 'KeyQ', true)).toBe(false)
    b.weapon = 'blasters'
    expect(skillKey(b, 'Mouse2', true)).toBe(false)
    expect(skillKey(b, 'KeyQ', false)).toBe(false)
    expect(skillKey(b, 'KeyQ', true)).toBe(true)
    let seq = 0
    const send = (bits: number) => {
      s.action('p0', {
        type: 'move',
        id: '',
        key: pack(++seq, { bits, mx: 0, mz: 0, yaw: 0, pitch: 0 }),
        n: 0,
      })
      s.tick(dt)
    }
    for (const bits of [bit.jump, bit.run, bit.fire, bit.use, bit.crouch, bit.fire | bit.run, -1]) send(bits)
    expect(b.casts).toBe(0)
    send(bit.skill)
    expect(heard.has('beam')).toBe(true)
    run(s, 8)
    send(bit.skill)
    expect(b.casts).toBe(1)
    send(0)
    send(bit.skill)
    expect(b.casts).toBe(2)
  })
  it('holsters without losing gear or blocking movement and requires a fresh Overcharge press', () => {
    const s = start('normal')
    s.credits = 128
    s.action('p0', { type: 'arm', id: 'blasters', key: 'p0', n: 0 })
    land(s)
    const me = s.mate('p0')!,
      b = me.body
    const toggle = () => s.action(me.id, { type: 'holster', id: '', key: '', n: 0 })
    const move = (bits: number) => step(b, { mx: 0, mz: 1, yaw: 0, pitch: 0, bits }, dt, s.level.ground)
    toggle()
    const before = b.z
    move(bit.skill | bit.fire)
    expect(b.z).toBeLessThan(before)
    expect(b).toMatchObject({ weapon: 'blasters', holstered: true, shots: 0, casts: 0 })
    expect(s.view(me.id).crew.find((q) => q.id === me.id)?.holstered).toBe(true)
    toggle()
    move(bit.skill)
    expect(b.casts).toBe(0)
    move(0)
    move(bit.skill | bit.fire)
    expect(b.shots).toBe(1)
    for (let i = 0; i < 1200; i++) move(bit.skill)
    expect(b.casts).toBe(1)
    move(0)
    move(bit.skill)
    expect(b.casts).toBe(2)
  })
})
describe('hostile guests', () => {
  it('cannot fire, search or take seats from afar, or break the match', () => {
    const s = start('hard')
    s.join('p1', 'B')
    s.phase = 'space'
    s.pirates.due = 0
    const bad = [-1, 1e6, 0.5, 0],
      text = ['', 'x', '__proto__', 'NaN,1,1,1,1,1', '1,Infinity,0,0,0,63', '-5,0,0,0,0,0']
    for (const type of ['use', 'move', 'remote', 'hold', 'hero', 'swap', 'drop', 'ping', 'x'])
      for (const id of [
        'gun1',
        'gun2',
        'relay',
        'breaker',
        'spot:gun1',
        'search:0',
        'search:-1',
        'search:9999',
        ...text,
      ])
        for (const n of bad) for (const key of text) s.action('p1', { type, id, key, n })
    run(s, 8)
    land(s)
    const before = [...s.searched]
    for (let i = -2; i < 60; i++)
      for (const id of ['search' + i, 'search:' + i, 'cache' + i])
        s.action('p1', { type: 'use', id, key: '', n: i })
    run(s, 4)
    expect(s.searched).toEqual(before)
    expect(JSON.stringify(s.view('p1')).length).toBeLessThan(20000)
    expect(Number.isFinite(s.ship.x + s.mate('p1')!.body.x)).toBe(true)
  })
})
