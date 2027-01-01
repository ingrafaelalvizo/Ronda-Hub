import { describe, expect, it } from 'vitest'
import { rules, weapons } from './data'
import { Sim } from './sim'
import { bit, body, equip, Lock, pack, step, toggleHolster, type Body } from './walk'

const dt = 1 / 60
const ground = new Sim(17, { crew: 0, contract: 1 }, () => 'p0').level.ground
function tick(b: Body, bits = 0) {
  step(b, { mx: 0, mz: 0, yaw: 0, pitch: 0, bits }, dt, ground)
}

describe('weapon power packs', () => {
  it.each(['blasters', 'scatter', 'pistol', 'smg', 'rifle'] as const)(
    'pauses %s even with a held trigger',
    (id) => {
      const b = body('quill')
      equip(b, id)
      const spec = weapons[id].pack!
      for (let n = 0; !b.recharge && n < 600; n++) tick(b, bit.fire)
      expect(b).toMatchObject({ cells: 0, shots: spec.cells, recharge: spec.seconds })
      for (let n = 1; n < spec.seconds * 60; n++) tick(b, bit.fire)
      expect(b.shots).toBe(spec.cells)
      for (let n = 0; n < 3; n++) tick(b, bit.fire)
      expect(b).toMatchObject({ shots: spec.cells + 1, cells: spec.cells - 1, recharge: 0 })
    },
  )
  it('reloads only what the reserve still holds', () => {
    const b = body('quill')
    equip(b, 'pistol')
    Object.assign(b, { cells: 1, reserve: 4 })
    tick(b, bit.fire)
    for (let n = 0; n < 120; n++) tick(b)
    expect(b).toMatchObject({ cells: 4, reserve: 0, recharge: 0 })
  })
  it('topping up early cannot be skipped by drawing or reselecting the same gun', () => {
    const b = body('quill')
    equip(b, 'blasters')
    tick(b, bit.fire)
    toggleHolster(b)
    toggleHolster(b)
    equip(b, 'blasters')
    for (let n = 0; n < 40; n++) tick(b, bit.fire)
    expect(b.shots).toBe(1)
    expect(b.recharge).toBeGreaterThan(0)
    for (let n = 0; n < 100; n++) tick(b)
    expect(b.cells).toBe(weapons.blasters.pack!.cells)
    expect(b.recharge).toBe(0)
  })
  it('keeps melee attacks and escape struggles usable and separates turret fire', () => {
    const b = body('quill')
    equip(b, 'blasters')
    b.lock = Lock.seat
    for (let n = 0; n < 90; n++) tick(b, bit.fire)
    expect(b.shots).toBe(0)
    b.lock = Lock.held
    tick(b, bit.fire)
    expect(b.cells).toBe(weapons.blasters.pack!.cells)
    expect(b.shots).toBe(1)
    b.lock = Lock.free
    equip(b, 'sword')
    for (let n = 0; n < 150; n++) tick(b, bit.fire)
    expect(b.shots).toBeGreaterThan(3)
    expect(b.recharge).toBe(0)
  })
  it('enforces empty packs on the server and includes the remaining charge time on reconnect', () => {
    const sim = new Sim(12, { crew: 0, contract: 1 }, () => 'p0')
    sim.join('p0', 'Pilot')
    sim.setHero(sim.mate('p0')!, 'quill')
    sim.phase = 'space'
    sim.canLand = () => ''
    sim.land('moss')
    for (let n = 0; n < 60 * rules.landing + 3; n++) sim.tick(dt)
    const b = sim.mate('p0')!.body
    equip(b, 'blasters')
    const fire = (seq: number) => {
      const key = pack(seq, { mx: 0, mz: 0, yaw: 0, pitch: 0, bits: bit.fire })
      sim.action('p0', { type: 'move', key, id: '', n: 0 })
      sim.tick(dt)
    }
    let seq = 0
    while (seq < 300 && !b.recharge) fire(++seq)
    const before = sim.view('p0').me!.body
    expect(before.cells).toBe(0)
    expect(before.recharge).toBeGreaterThan(1)
    for (let n = 0; n < 60; n++) fire(++seq)
    expect(b.shots).toBe(before.shots)
    expect(sim.view('p0').me!.body.recharge).toBeCloseTo(before.recharge - 1, 2)
  })
})
