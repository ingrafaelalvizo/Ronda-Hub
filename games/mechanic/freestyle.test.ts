import { expect, it } from 'vitest'
import { verdict } from './inspect'
import { broughtIn, Sim } from './sim'
import { boltPos } from './rules'
function garage() {
  const sim = new Sim(18, { shift: 3 })
  sim.s = broughtIn(18, 0, 3, ['battery', 'plugs', 'brakes', 'oil'], 'normal', {})
  sim.join('a', 'Alex')
  sim.join('b', 'Bee')
  sim.tick(6.2)
  return sim
}
it('pins each inspection finding for the player who asked, including fasteners, then follows the repair', () => {
  const sim = garage(),
    s = sim.s
  sim.message('b', { type: 'locate', on: true })
  expect(sim.view('a').pins).toBeUndefined()
  expect(sim.view('b').diagnostics).toBeUndefined()
  expect(sim.view('b').pins?.some((p) => p.text === 'Battery is dead')).toBe(true)
  s.parts.battery.bad = undefined
  expect(sim.view('b').pins?.some((p) => p.text === 'Battery is dead')).toBe(false)
  s.bolts['wheelFL:1'] = 0
  s.bolts['wheelFR:0'] = 9
  s.cool = 0.15
  s.leads.fuel.at = ''
  s.hood = 1
  const pins = sim.view('b').pins!
  expect(pins.map((p) => p.at)).toContainEqual(boltPos(s, 'wheelFL', 1))
  expect(pins.every((p) => p.at.every(Number.isFinite))).toBe(true)
  expect(new Set(pins.map((p) => p.text))).toEqual(new Set(verdict(s).faults.map((f) => f.text)))
  sim.message('b', { type: 'locate', on: false })
  expect(sim.view('b').pins).toBeUndefined()
})
it('shares a motor swap and accessories without erasing faults or adding a penalty, and lets the team undo a blast', () => {
  const sim = garage(),
    s = sim.s,
    old = verdict(s)
  const mod = (key: string) => {
    sim.message('a', { type: 'custom', key, n: 0 })
    s.t += 0.5
  }
  for (const key of ['motor', 'neon', 'wing', 'exhaust']) mod(key)
  expect(sim.view('b').mods).toMatchObject({ motor: 'a', neon: true, wing: true, exhaust: true })
  expect(verdict(s)).toEqual(old)
  sim.message('b', { type: 'custom', key: 'oil', n: 1 })
  expect(s.mods.spill).toBe('')
  mod('oil')
  expect(verdict(s).fx).toBe('explode')
  mod('flush')
  expect(verdict(s)).toEqual(old)
  mod('cool')
  sim.drive()
  expect(sim.done[0].verdict.fx).toBe('explode')
  mod('flush')
  expect(s.mods.spill).toBe('cool')
  sim.tick(17)
  sim.tick(31)
  expect(sim.s.mods).toMatchObject({ motor: '', spill: '', neon: false, wing: false, exhaust: false })
})
