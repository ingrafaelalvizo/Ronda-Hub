import { describe, expect, it } from 'vitest'
import type { Packet } from '../common/net'
import { hpOf, species, type Kind } from './data'
import { aboard, canBoard, launch, provisions, tank, yacht } from './dive'
import { visitors } from './expedition'
import { bits, Lock, pack } from './move'
import { Sim } from './sim'
import { floor, zoneAt } from './world'

function survey(pvp = 'on') {
  const events: Record<string, unknown>[] = []
  const s = new Sim(77, { time: '20', life: 'normal', pvp }, (e) => {
    events.push(e)
  })
  s.animals = []
  s.byId.clear()
  s.schools = []
  s.fleet.boats = []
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
  it('walks off a tropical boat, dives, surfaces and restocks with no growth', () => {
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
    const food = a.food
    swim(bits.rest, 50)
    expect(a.food).toBeGreaterThan(food)
    expect(a.dive!.meals).toBe(provisions - 1)
    expect(a.b.g).toBe(1)
    expect(a.prime).toBe(false)
    swim(bits.up, 215)
    expect(a.dive!.air).toBe(tank)
    expect(canBoard(a.b)).toBe(true)
    swim(bits.use)
    expect(aboard(a.b)).toBe(true)
    expect(a.dive!.meals).toBe(provisions)
    expect(s.view(a.id).me?.mouth).toBeNull()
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
  it('cannot feed on a human or use smell and needs both air and food', () => {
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
    expect(a.food).toBeLessThan(food)
    a.dive!.air = tank
    a.food = 0
    const hp = a.hp
    swim(0, 90)
    expect(a.hp).toBeLessThan(hp)
    swim(bits.fwd | bits.up, 180, -1.35)
    expect(a.b.y).toBeGreaterThan(0)
  })
  it('keeps survey visitors occasional, harmless and capped at two tropical divers', () => {
    const hours = Array.from({ length: 720 }, (_, i) => visitors(i))
    expect(new Set(hours.map((q) => q.divers))).toEqual(new Set([0, 1, 2]))
    expect(hours.filter((q) => q.divers > 0).length).toBeLessThan(hours.length / 2)
    expect(hours.filter((q) => q.icebreaker).length).toBeLessThan(hours.length / 2)
    expect(hours.some((q) => q.icebreaker)).toBe(true)
    expect(new Sim(92, { time: '20', life: 'wild', pvp: 'on' }).animals.some((a) => a.kind === 'human')).toBe(
      false,
    )
  })
})
