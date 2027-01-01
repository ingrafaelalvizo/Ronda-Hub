import { describe, expect, it } from 'vitest'
import { armory, ration, rules, spareMax, weapons } from './data'
import { drive } from './crewbot'
import { beast } from './mobs'
import { ambushOdds } from './raid'
import { Sim, type Mate } from './sim'
import { bit, dry, Lock, pack } from './walk'

const dt = 1 / 60
const start = (options = {}, seed = 12) => {
  const s = new Sim(seed, { crew: 0, contract: 1, ...options }, () => 'p0')
  for (const n of [0, 1]) s.join('p' + n, 'Pilot ' + n)
  s.phase = 'space'
  return s
}
const land = (s: Sim, id = 'moss') => {
  s.canLand = () => ''
  s.land(id)
  for (let n = 0; n < 60 * rules.landing + 3; n++) s.tick(dt)
  expect(s.phase).toBe('ground')
  s.mobs = []
}
const act = (s: Sim, id: string, type: string, a = {}) => s.action(id, { type, id: '', key: '', n: 0, ...a })
// Two crew members facing each other on the landing site, `gap` metres apart.
const duel = (s: Sim, gap: number): [Mate, Mate] => {
  const a = s.mate('p0')!,
    b = s.mate('p1')!
  Object.assign(a.body, { x: -2, y: 0, z: 16, yaw: -Math.PI / 2, pitch: 0 })
  Object.assign(b.body, { x: -2 + gap, y: 0, z: 16 })
  return [a, b]
}

describe('finite ammunition', () => {
  it('sells every gun with a full magazine and sensible spares', () => {
    for (const { id, price } of armory) {
      const spec = weapons[id].pack
      if (!spec) continue
      const s = start()
      s.credits = price
      Object.assign(s.mate('p0')!.body, { x: -2, y: 1.2, z: 1.2 })
      act(s, 'p0', 'arm', { id, key: 'p0' })
      expect(s.credits).toBe(0)
      expect(s.mate('p0')!.body).toMatchObject({ weapon: id, cells: spec.cells, reserve: spec.spare })
      expect(spec.price).toBeLessThan(price / 5)
      expect(spec.box).toBeGreaterThanOrEqual(spec.cells)
    }
  })
  it('spends the reserve on reloads and then only clicks', () => {
    const s = start()
    land(s)
    const c = s.mate('p0')!,
      b = c.body
    Object.assign(b, { x: 0, y: 0, z: 16 })
    c.levels.pistol = 1
    s.swap(c, 'pistol')
    let seq = 0
    const fire = (bits: number) => {
      act(s, 'p0', 'move', { key: pack(++seq, { mx: 0, mz: 0, yaw: 3, pitch: 0.4, bits }) })
      s.tick(dt)
    }
    const all = weapons.pistol.pack!.cells + weapons.pistol.pack!.spare
    for (let n = 0; n < 3000 && !dry(b); n++) fire(bit.fire)
    expect(b.shots).toBe(all)
    for (let n = 0; n < 200; n++) fire(bit.fire | bit.reload)
    expect(b).toMatchObject({ shots: all, cells: 0, reserve: 0, recharge: 0 })
    expect(s.view('p0').me!.body.reserve).toBe(0)
    expect(s.view('p0').crew[0].ammo.pistol).toBe(0)
  })
  it('reloads early on request without creating rounds', () => {
    const s = start()
    land(s)
    const c = s.mate('p0')!,
      b = c.body
    c.levels.smg = 1
    s.swap(c, 'smg')
    const total = b.cells + b.reserve
    b.cells -= 9
    for (let n = 1; n < 150; n++) {
      act(s, 'p0', 'move', { key: pack(n, { mx: 0, mz: 0, yaw: 0, pitch: 0, bits: bit.reload }) })
      s.tick(dt)
    }
    expect(b.cells).toBe(weapons.smg.pack!.cells)
    expect(b.cells + b.reserve).toBe(total - 9)
  })
  it('sells packs at the bench for yourself and AI crewmates only, up to a limit', () => {
    const s = start({ crew: 3 })
    const me = s.mate('p0')!,
      bot = s.crew.find((c) => c.bot)!
    for (const c of [me, bot, s.mate('p1')!]) {
      c.levels.rifle = 1
      s.swap(c, 'rifle')
      Object.assign(c.body, { x: -2, y: 1.2, z: 1.2 })
    }
    const spec = weapons.rifle.pack!
    s.credits = 999
    const buy = (key: string, id = 'rifle') => act(s, 'p0', 'ammo', { id, key })
    buy('p0')
    buy(bot.id)
    expect(me.body.reserve).toBe(spec.spare + spec.box)
    expect(bot.body.reserve).toBe(spec.spare + spec.box)
    expect(s.credits).toBe(999 - spec.price * 2)
    buy('p1')
    buy('p0', 'scatter')
    buy('p0', 'sword')
    buy('p0', '__proto__')
    expect(s.credits).toBe(999 - spec.price * 2)
    for (let n = 0; n < 9; n++) buy('p0')
    expect(me.body.reserve).toBe(spareMax('rifle'))
    const paid = s.credits
    buy('p0')
    expect(s.credits).toBe(paid)
    me.body.reserve = 0
    s.credits = spec.price - 1
    buy('p0')
    expect(me.body.reserve).toBe(0)
    s.credits = 99
    me.body.z = 7
    me.body.x = 3
    buy('p0')
    expect(s.credits).toBe(99)
  })
  it('keeps each gun’s rounds through swaps, hero changes and landings, and tops up broke crews', () => {
    const s = start()
    const c = s.mate('p0')!
    c.levels = { pistol: 1, smg: 1, knife: 1 }
    s.swap(c, 'pistol')
    Object.assign(c.body, { cells: 3, reserve: 11 })
    s.swap(c, 'smg')
    Object.assign(c.body, { cells: 0, reserve: 0 })
    s.swap(c, 'knife')
    s.swap(c, 'pistol')
    expect(c.body).toMatchObject({ cells: 3, reserve: 11 })
    s.setHero(c, c.body.hero === 'rocky' ? 'daxer' : 'rocky')
    expect(c.body).toMatchObject({ weapon: 'pistol', cells: 3, reserve: 11 })
    s.credits = 0
    land(s)
    for (const q of s.crew) Object.assign(q.body, { x: 0, y: 1.2, z: 2 })
    expect(c.body).toMatchObject({ cells: 3, reserve: 11 })
    s.launch()
    for (let n = 0; n < 60 * rules.launch + 3; n++) s.tick(dt)
    expect(s.phase).toBe('space')
    expect(s.rounds(c, 'pistol')).toBe(ration('pistol'))
    expect(s.rounds(c, 'smg')).toBe(ration('smg'))
  })
  it('hands a bot’s gun to a late joiner and returns a leaver’s own gear', () => {
    const s = new Sim(9, { crew: 5, contract: 1 }, () => 'p0')
    s.join('p0', 'Pilot')
    s.phase = 'space'
    for (const c of s.crew.filter((q) => q.bot)) {
      c.levels.blasters = 2
      s.swap(c, 'blasters')
      Object.assign(c.body, { cells: 5, reserve: 9 })
    }
    s.join('late', 'Late')
    const late = s.mate('late')!
    expect(late.levels.blasters).toBe(2)
    expect(late.body).toMatchObject({ weapon: 'blasters', cells: 5, reserve: 9 })
    late.body.reserve = 2
    s.leave('late')
    s.join('late', 'Late')
    expect(s.mate('late')!.body).toMatchObject({ weapon: 'blasters', cells: 5, reserve: 2 })
  })
  it('lets an AI draw a blade when dry and restock at the bench', () => {
    const s = start({ crew: 3 })
    const bot = s.crew.find((c) => c.bot)!
    bot.levels = { pistol: 1, knife: 1 }
    s.swap(bot, 'pistol')
    Object.assign(bot.body, { cells: 0, reserve: 0 })
    s.credits = 0
    for (let n = 0; n < 60; n++) s.tick(dt)
    expect(bot.body.weapon).toBe('knife')
    s.credits = 200
    for (let n = 0; n < 60 * 12; n++) s.tick(dt)
    expect(bot.body.weapon).toBe('pistol')
    expect(s.rounds(bot, 'pistol')).toBeGreaterThanOrEqual(weapons.pistol.pack!.box)
    expect(s.credits).toBe(200 - weapons.pistol.pack!.price)
  })
  it('has an unarmed-style AI survive an empty gun next to a creature', () => {
    const s = start({ crew: 3 })
    land(s)
    const bot = s.crew.find((c) => c.bot)!
    bot.levels = { smg: 1 }
    s.swap(bot, 'smg')
    Object.assign(bot.body, { x: 0, y: 0, z: 20, cells: 0, reserve: 0 })
    s.mobs = [beast(900, 'skitter', { x: 0, y: 0, z: 22 }, 1)]
    s.mobs[0].target = bot.id
    const plan = drive(s, bot, dt)
    expect(plan.bits & bit.fire).toBe(0)
    expect(plan.mz).toBeGreaterThan(0)
  })
})

describe('friendly fire', () => {
  it('hurts crewmates with bullets and names the shooter when they go down', () => {
    const s = start()
    land(s)
    const [a, b] = duel(s, 5)
    a.levels.rifle = 1
    s.swap(a, 'rifle')
    a.body.aim = true
    const hp = b.hp
    s.attack(a)
    expect(b.hp).toBe(hp - Math.round(weapons.rifle.damage * rules.friendly))
    expect(s.view('p0').me!.crossfire).toEqual({ name: b.name, mine: true })
    expect(s.view('p1').me!.crossfire).toEqual({ name: a.name, mine: false })
    b.hp = 1
    s.attack(a)
    expect(b.body.lock).toBe(Lock.down)
    expect(s.notes.some((n) => n.text.includes(b.name) && n.text.includes('shot by ' + a.name))).toBe(true)
    // A downed crewmate cannot be finished off.
    s.attack(a)
    expect(b.body.lock).toBe(Lock.down)
    expect(a.kills).toBe(0)
  })
  it('covers blades and mines, and walls still protect', () => {
    const s = start()
    land(s)
    const [a, b] = duel(s, 1.6)
    a.levels.sword = 1
    s.swap(a, 'sword')
    let hp = b.hp
    s.attack(a)
    expect(b.hp).toBeLessThan(hp)
    Object.assign(b.body, { x: -5 })
    hp = b.hp
    s.attack(a)
    expect(b.hp).toBe(hp)
    Object.assign(b.body, { x: 0, z: 18, vx: 0, vz: 0 })
    s.zones.push({ id: 5, kind: 'mine', x: 0, y: 0, z: 19, r: 3.4, t: 9, by: a.id })
    s.mobs = [beast(901, 'brute', { x: 0, y: 0, z: 19.5 }, 1)]
    b.hp = 2
    s.tick(dt)
    expect(b.body.lock).toBe(Lock.down)
    expect(s.notes.some((n) => n.text.includes('blown up by ' + a.name))).toBe(true)
  })
  it('can be switched off for the room', () => {
    const s = start({ friendly: 'off' })
    land(s)
    const [a, b] = duel(s, 4)
    a.levels.rifle = 1
    s.swap(a, 'rifle')
    a.body.aim = true
    const hp = b.hp
    s.attack(a)
    expect(b.hp).toBe(hp)
  })
  it('keeps an AI from firing while a teammate stands in the way', () => {
    const s = start({ crew: 3 })
    land(s)
    const bot = s.crew.find((c) => c.bot)!,
      friend = s.mate('p0')!
    bot.levels = { smg: 1 }
    s.swap(bot, 'smg')
    Object.assign(s.mate('p1')!.body, { x: 20, y: 0, z: 10 })
    s.mobs = [beast(902, 'brute', { x: 0, y: 0, z: 26 }, 1)]
    const fires = (x: number) => {
      let n = 0
      for (let i = 0; i < 40; i++) {
        Object.assign(bot.body, { x: 0, y: 0, z: 15, yaw: Math.PI, pitch: 0 })
        Object.assign(friend.body, { x, y: 0, z: 19 })
        const plan = drive(s, bot, dt)
        bot.body.pitch = plan.pitch
        if (plan.bits & bit.fire) n++
      }
      return n
    }
    expect(fires(0)).toBe(0)
    expect(fires(5)).toBeGreaterThan(20)
  })
})

describe('space pirates', () => {
  it('raises the chance a little and stays on Hardcore', () => {
    for (const [cargo, old] of [
      [true, 0.12],
      [false, 0.06],
    ] as const) {
      expect(ambushOdds(cargo) / old).toBeGreaterThanOrEqual(1.15)
      expect(ambushOdds(cargo) / old).toBeLessThanOrEqual(1.25)
    }
    let due = 0
    const s = start({ danger: 'hard' }, 77)
    for (let n = 0; n < 6000; n++) {
      s.pirates.reset()
      if (s.pirates.due < Infinity) due++
    }
    expect(due / 6000).toBeGreaterThan(0.06)
    expect(due / 6000).toBeLessThan(0.085)
    const calm = start({ danger: 'normal' })
    Object.assign(calm.ship, { x: 0, y: 260, z: 700, speed: 40, throttle: 0.5 })
    calm.pirates.due = 0
    for (let n = 0; n < 120; n++) calm.tick(dt)
    expect(calm.raid).toBe(false)
  })
})
