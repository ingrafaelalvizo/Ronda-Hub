import { describe, expect, it } from 'vitest'
import type { Packet } from '../common/net'
import { hpOf, species, type Kind } from './data'
import { aboard, afloat, canBoard, canDrive, launch, tank, toDeck, yacht } from './dive'
import { bits, Lock, pack } from './move'
import { Sim } from './sim'
import { blocks, floor, zoneAt } from './world'

function survey(pvp = 'on') {
  const events: Record<string, unknown>[] = []
  const s = new Sim(77, { time: '20', life: 'normal', pvp }, (e) => {
    events.push(e)
  })
  s.animals = []
  s.byId.clear()
  s.schools = []
  s.fleet.boats = []
  s.people.tours = []
  s.people.bathers = []
  const add = (id: string, kind: Kind) => {
    s.join(id, id)
    s.action(id, { type: 'spawn', key: kind, id: species[kind].spawns[0] } as Packet)
    return s.byId.get(id)!
  }
  const a = add('diver', 'human')
  let seq = 0
  const swim = (buttons = 0, frames = 1, pitch = 0) => {
    for (let i = 0; i < frames; i++) {
      s.action(a.id, { type: 'move', key: pack(++seq, { bits: buttons, pitch, yaw: 0 }) } as Packet)
      s.tick(1 / 60)
    }
  }
  return { s, a, add, swim, events }
}

describe('Ocean field investigator', () => {
  it('walks off a tropical boat, dives, surfaces and climbs back with no growth', () => {
    const { s, a, swim } = survey()
    expect(a.b).toMatchObject({ ...launch, land: true, camera: true, g: 1 })
    expect(zoneAt(a.b.x, a.b.z)).toBe('tropics')
    expect(floor(a.b.x, a.b.z)).toBeLessThan(-2)
    expect(s.points(a)).toBe(0)
    swim(bits.fwd, 160)
    expect(aboard(a.b)).toBe(false)
    swim(bits.down, 100)
    expect(a.b.y).toBeLessThan(-2)
    expect(canBoard(a.b)).toBe(false)
    expect(a.dive!.air).toBeLessThan(tank)
    expect(a.b.g).toBe(1)
    expect(a.prime).toBe(false)
    swim(bits.up, 215)
    expect(a.dive!.air).toBe(tank)
    expect(canBoard(a.b)).toBe(true)
    swim(bits.use)
    expect(aboard(a.b)).toBe(true)
    expect(s.view(a.id).me?.mouth).toBeNull()
  })
  it('climbs onto the floating station, walks the deck and steps off again', () => {
    const { a, swim } = survey()
    const hub = blocks.find((q) => q.use === 'hub')!
    Object.assign(a.b, { x: hub.x, y: -0.2, z: hub.z + hub.r + 0.4, vx: 0, vy: 0, vz: 0, land: false })
    swim(bits.fwd, 30)
    expect(a.b.land).toBe(false)
    swim(bits.fwd | bits.up, 30)
    expect(a.b.land).toBe(true)
    expect(a.b.y).toBeGreaterThan(hub.top + 1)
    swim(bits.fwd, 120)
    expect(a.b.land).toBe(true)
    expect(a.b.z).toBeLessThan(hub.z + hub.r - 3)
    swim(bits.back, 900)
    expect(a.b.land).toBe(false)
    expect(a.b.y).toBeLessThan(0.4)
  })
  it('records visible wildlife only once and resolves harpoons independently of bites', () => {
    const { s, a, swim, add, events } = survey()
    Object.assign(a.b, { x: 60, y: -20, z: 120, land: false })
    const orca = add('wild', 'orca')
    Object.assign(orca.b, { x: 60, y: -20, z: 115, g: 1 })
    orca.hp = hpOf('orca', 1)
    orca.grace = 0
    const initial = orca.hp
    swim(bits.bite, 67)
    expect(events.filter((e) => e.type === 'photo')).toHaveLength(1)
    expect(a.dive!.record).toEqual(['orca'])
    expect(orca.hp).toBe(initial)
    swim()
    swim(bits.bite)
    expect(s.points(a)).toBe(100)
    swim(bits.pin, 60)
    expect(a.b.camera).toBe(false)
    swim(bits.bite)
    expect(orca.bleed).toBeGreaterThan(0)
    expect(orca.hp).toBeCloseTo(initial - 42, 0)
    swim()
    swim(bits.bite)
    expect(events.filter((e) => e.type === 'dart')).toHaveLength(1)
    expect(a.ate).toBe(0)
    expect(a.b.g).toBe(1)
    expect(s.scores().find((r) => r.id === a.id)?.detail).toContain('1 species photographed')
  })
  it('rejects distant or hidden wildlife and respects PvP settings', () => {
    const { add, a, swim } = survey('off')
    Object.assign(a.b, { x: 60, y: -20, z: 120, land: false })
    const t = add('other', 'dolphin')
    Object.assign(t.b, { x: 60, y: -20, z: 82 })
    t.grace = 0
    swim(bits.bite)
    expect(a.dive!.record).toHaveLength(0)
    t.b.z = 116
    t.b.lock = Lock.hidden
    swim(0, 50)
    swim(bits.bite)
    expect(a.dive!.record).toHaveLength(0)
    t.b.lock = Lock.free
    swim(bits.power, 60)
    swim(bits.bite)
    expect(t.hp).toBe(hpOf('dolphin', t.b.g))
  })
  it('cannot feed on a human or use smell, needs air and never gets hungry', () => {
    const { s, a, add, swim, events } = survey()
    const b = add('crew', 'human')
    const food = a.food
    s.feed(a, 'meat', 1, false, 'human')
    expect(a.food).toBe(food)
    Object.assign(a.b, { x: yacht.x, y: -4, z: yacht.z - 12, land: false })
    Object.assign(b.b, { x: a.b.x, y: -4, z: a.b.z - 2, land: false })
    b.grace = 0
    expect(s.fair(a, b)).toBe(false)
    s.action(a.id, { type: 'sense' } as Packet)
    expect(events.some((e) => e.type === 'sense')).toBe(false)
    a.dive!.air = 0.15
    swim(0, 90)
    expect(a.hp).toBeLessThan(hpOf('human', 1))
    expect(a.food).toBe(100)
    a.dive!.air = tank
    a.food = 0
    const hp = a.hp
    swim(0, 90)
    expect(a.hp).toBeGreaterThanOrEqual(hp)
    swim(bits.fwd | bits.up, 180, -1.35)
    expect(a.b.y).toBeGreaterThan(0)
  })
  it('drives the boat from the wheel, carries its driver and stops before running aground', () => {
    const { s, a, swim } = survey()
    expect(canDrive(a.b)).toBe(true)
    swim(bits.use)
    expect(a.b.helm).toBe(true)
    const from = { x: a.b.bx!, z: a.b.bz! }
    swim(bits.fwd, 180)
    expect(a.b.bv).toBeGreaterThan(8)
    expect(from.z - a.b.bz!).toBeGreaterThan(12)
    const seat = toDeck(a.b, a.b.x, a.b.z)
    expect(Math.hypot(seat.x, seat.z)).toBeLessThan(2)
    swim(bits.fwd | bits.right, 90)
    expect(a.b.byaw).toBeLessThan(-0.5)
    expect(aboard(a.b)).toBe(true)
    // Let go, walk about on a boat that is still gliding, then dive and come back to it.
    swim()
    swim(bits.use)
    expect(a.b.helm).toBe(false)
    swim(0, 240)
    expect(a.b.bv).toBe(0)
    expect(aboard(a.b)).toBe(true)
    const moored = { x: a.b.bx!, z: a.b.bz! }
    swim(bits.right, 160)
    expect(aboard(a.b)).toBe(false)
    expect({ x: a.b.bx, z: a.b.bz }).toEqual(moored)
    swim(bits.up, 60)
    expect(canBoard(a.b)).toBe(true)
    swim(bits.use)
    expect(aboard(a.b)).toBe(true)
    // Full throttle at the nearest island never puts the hull on the sand.
    swim(bits.up)
    swim(bits.fwd, 40)
    Object.assign(a.b, { bx: yacht.x, bz: yacht.z, byaw: -Math.PI / 2, bv: 0, helm: true })
    Object.assign(a.b, { x: yacht.x, z: yacht.z, land: true, y: launch.y })
    swim(bits.fwd | bits.run, 900)
    expect(afloat(a.b.bx!, a.b.bz!, a.b.byaw!)).toBe(true)
    expect(s.view(a.id).sea!.craft).toHaveLength(1)
  })
  it('gives every investigator a separate mooring', () => {
    const { a, add } = survey()
    const b = add('crew', 'human')
    expect(Math.hypot(a.b.bx! - b.b.bx!, a.b.bz! - b.b.bz!)).toBeGreaterThan(9)
    expect(aboard(b.b)).toBe(true)
  })
})
