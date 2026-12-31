import { describe, it, expect } from 'vitest'
import { heroes, heroIds, mobs, place, places, rules } from './data'
import { isInside } from './ground'
import { Sim } from './sim'
import { stepMob } from './mobs'
import { haunt } from './haunt'

const dt = 1 / 60
function visit(world: string, seed: number, crew = 0) {
  const s = new Sim(seed, { crew, contract: 1 }, () => 'pilot')
  s.join('pilot', 'Pilot')
  const player = s.mate('pilot')!
  s.setHero(player, 'quill')
  s.phase = 'space'
  const p = place(world)!
  Object.assign(s.ship, { x: p.at[0], y: p.at[1], z: p.at[2] + p.size + 40 })
  s.land(world)
  for (let i = 0; i < 60 * (rules.landing + 0.1); i++) s.tick(dt)
  expect(s.phase).toBe('ground')
  return { s, player, b: player.body }
}

describe('landing site ecology', () => {
  it('leaves both approaches outside the landing zone and keeps the quiet day roll secret', () => {
    const { s, b, player } = visit('moss', 6)
    for (const gate of s.level.gates) expect(Math.hypot(gate.out.x, gate.out.z)).toBeGreaterThan(85)
    expect(s.level.props.filter((q) => q.kind === 'tree' && q.s > 2.4).length).toBeGreaterThan(12)
    const hart = s.mobs.find((m) => m.kind === 'hart')!
    expect(hart).toBeDefined()
    expect(isInside(hart.x)).toBe(false)
    expect(s.notes.some((q) => /hart|lurking/i.test(q.text))).toBe(false)
    for (const kind of ['hart', 'maw', 'moth'] as const)
      expect(s.addMob(kind, s.level.gates[0].in)).toBeUndefined()
    Object.assign(b, { x: 0, y: 0, z: 14, crouch: true })
    Object.assign(hart, { x: 0, y: 0, z: 21, think: 0 })
    player.light = false
    stepMob(s, hart, dt)
    expect(hart.target).toBe('')
    b.crouch = false
    hart.think = 0
    stepMob(s, hart, dt)
    expect(hart.target).toBe(player.id)
    expect(s.fx.some((f) => f.k === 'cry')).toBe(false)
    const quiet = visit('moss', 5).s
    expect(quiet.mobs.every((m) => isInside(m.x))).toBe(true)
  })

  it('mixes common residents with specialists that live below the entry floor', () => {
    const dangerous = places.filter((p) => p.kind === 'danger')
    expect(dangerous.every((p) => p.mobs.some(([k]) => k === 'skitter'))).toBe(true)
    for (const [world, seed, kind] of [
      ['violet', 1, 'widow'],
      ['ossuary', 5, 'bearer'],
    ] as const) {
      const { s } = visit(world, seed)
      const mob = s.mobs.find((m) => m.kind === kind)!
      expect(mob).toBeDefined()
      expect(s.level.rooms[s.roomOf(mob)].level).toBeGreaterThan(1)
      expect(dangerous.filter((p) => p.mobs.some(([k]) => k === kind)).map((p) => p.id)).toEqual([world])
    }
  })
  it('keeps ordinary pursuits slower than the slowest sprint even on floor three', () => {
    const slowest = Math.min(...heroIds.map((id) => heroes[id].run))
    for (const id of [
      'hart',
      'widow',
      'bearer',
      'skitter',
      'listener',
      'skinner',
      'mimic',
      'brute',
      'stalker',
    ] as const)
      expect(mobs[id].speed * 1.09).toBeLessThan(slowest)
  })

  it('shortens the grace period and increases creature damage on each descent', () => {
    const { s, b, player } = visit('violet', 1)
    const damage: number[] = [],
      timing: number[] = []
    for (const level of [1, 2, 3]) {
      const r = s.level.rooms.find((q) => q.level === level && q.type === 'hall')!
      Object.assign(b, { x: r.x, y: r.y, z: r.z })
      player.hp = 100
      s.hurt(player, 30, r, 'skitter')
      damage.push(100 - player.hp)
      s.visitT = 0
      haunt(s, place('violet')!, 1)
      timing.push(s.visitT)
    }
    for (const values of [damage, timing]) {
      expect(values[0]).toBeLessThan(values[1])
      expect(values[1]).toBeLessThan(values[2])
    }
  })
  it('lets a player evade a Glass Widow with darkness and a Pallbearer with stillness', () => {
    for (const [world, kind] of [
      ['violet', 'widow'],
      ['ossuary', 'bearer'],
    ] as const) {
      const { s, b, player } = visit(world, 12)
      const r = s.level.rooms.find((q) => q.level === 2 && q.type === 'hall')!
      s.mobs = []
      Object.assign(b, { x: r.x, y: r.y, z: r.z - 3, vx: 0, vz: 0 })
      const hunter = s.addMob(kind, { x: r.x, y: r.y, z: r.z + 3 })!
      player.light = false
      hunter.think = 0
      stepMob(s, hunter, dt)
      expect(hunter.target).toBe('')
      if (kind === 'widow') player.light = true
      else b.vz = 3
      hunter.think = 0
      stepMob(s, hunter, dt)
      expect(hunter.target).toBe(player.id)
      player.light = false
      b.vz = 0
      s.time += 1
      hunter.think = 0
      stepMob(s, hunter, dt)
      expect(hunter.target).toBe('')
    }
  })
  it('copies the specific bot, joins the group and unmasks up close', () => {
    const { s, b } = visit('violet', 12, 3)
    const copy = s.crew.find((c) => c.bot)!
    const r = s.level.rooms.find((q) => q.level === 2 && q.type === 'hall')!
    s.mobs = []
    Object.assign(b, { x: r.x, y: r.y, z: r.z - 3 })
    const mimic = s.addMob('skinner', { x: r.x, y: r.y, z: r.z + 3 })!
    Object.assign(mimic, { skin: heroIds.indexOf(copy.body.hero) + 1, copy: copy.id, state: 'pose', yaw: 0 })
    for (let i = 0; i < 45; i++) stepMob(s, mimic, dt)
    const view = s.view('pilot')
    expect(mimic.z).toBeLessThan(r.z + 2)
    expect(mimic.state).toBe('pose')
    expect(view.crew[view.mobs[0][11]].id).toBe(copy.id)
    b.z = mimic.z - 1
    stepMob(s, mimic, dt)
    expect(mimic.state).toBe('roar')
  })
})
