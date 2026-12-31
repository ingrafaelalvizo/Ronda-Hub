import { describe, expect, it } from 'vitest'
import { kinds, machines, paintLimit, propsAt, sockets, type V3 } from './data'
import { verdict } from './inspect'
import { act, touch } from './rules'
import { Sim, broughtIn } from './sim'
import { blocked } from './walk'

function open(n = 1) {
  const sim = new Sim(6, { shift: 3, level: 'hard' })
  sim.s = broughtIn(6, 0, 3, ['plugs', 'battery', 'brakes', 'oil'], 'hard', {})
  for (let i = 0; i < n; i++) sim.join('p' + i, 'Mechanic ' + i)
  sim.tick(6.1)
  const s = sim.s
  let seq = 0
  const doOp = (id: string, ...o: unknown[]) => sim.message(id, { type: 'm', s: ++seq, o })
  const at = (id: string, [x, , z]: V3) => Object.assign(s.crew[id], { x, z })
  return { sim, s, doOp, at }
}

describe('garage computer', () => {
  it('keeps manual inspection and role restrictions until someone physically connects the scanner', () => {
    const { sim, s, at, doOp } = open(6)
    for (const c of Object.values(s.crew)) expect(blocked(s, c.x, c.z)).toBe(false)
    const id = Object.keys(s.crew).find((k) => !s.crew[k].verbs.includes('wire'))!
    expect(sim.view(id).diagnostics).toBeUndefined()
    expect(sim.view(id).parts.battery.bad).toBeUndefined()
    at(id, [5, 1, -3])
    doOp(id, 'pull', 'scanner')
    expect(s.leads.scanner.by).toBe('')
    at(id, machines.laptop.p)
    doOp(id, 'pull', 'scanner')
    expect(s.leads.scanner.by).toBe(id)
    at(id, sockets.port.p)
    doOp(id, 'plug', 'plus')
    expect(s.leads.scanner.at).toBe('')
    doOp(id, 'plug', 'port')
    expect(s.leads.scanner.at).toBe('port')
    expect(s.hood).toBe(0)
    s.bolts['wheelFL:0'] = 1.01
    s.cool = 0.15
    s.leads.fuel.at = ''
    for (const who of Object.keys(s.crew)) {
      const v = sim.view(who)
      expect(v.diagnostics).toEqual(verdict(s).faults.map((f) => f.text))
      expect(v.diagnostics?.join(' ')).toMatch(/spark plug/)
      expect(v.diagnostics?.join(' ')).toMatch(/front left wheel/)
      expect(v.parts.battery.seen).toBe(1)
    }
    for (const p of Object.values(s.parts)) delete p.bad
    for (const key of Object.keys(s.bolts)) {
      if (key.startsWith('wheel')) s.bolts[key] = 1 + s.spec.wheel / 120
    }
    s.bolts['a.sump:0'] = 1 + s.spec.sump / 120
    s.old = false
    s.cool = 1
    s.leads.fuel.at = 'a.fuel'
    touch(s)
    expect(sim.view(id).diagnostics).toEqual([])
    doOp(id, 'pull', 'scanner')
    doOp(id, 'loose')
    expect(sim.view(id).diagnostics).toBeUndefined()
  })
})

describe('painting and props', () => {
  it('requires the brush, shares bounded strokes and preserves the bill, tips and base colour', () => {
    const { sim, s, at, doOp } = open()
    const before = verdict(s),
      base = s.car.paint,
      left = s.left
    doOp('p0', 'paint', 420, 123, 2, 1, 0)
    expect(s.paintwork).toBe('')
    at('p0', propsAt.brush!)
    doOp('p0', 'grab', 'brush')
    for (const invalid of [1024, -2, '1', 1.2, NaN, Infinity, null])
      doOp('p0', 'paint', invalid, 123, 2, 1, 0)
    expect(s.paintwork).toBe('')
    doOp('p0', 'paint', 420, 123, 2, 1, 0)
    doOp('p0', 'paint', 450, 134, 2, 1, 1)
    sim.tick(1)
    expect(s.left).toBe(left)
    expect(s.paintwork.length).toBe(10)
    expect(s.car.paint).toBe(base)
    expect(verdict(s)).toEqual(before)
    sim.join('late', 'Late')
    expect(sim.view('late').paintwork).toBe(s.paintwork)
    doOp('late', 'wash')
    expect(s.paintwork.length).toBe(10)
    sim.tick(1)
    expect(s.left).toBeLessThan(left)
    for (let i = 0; i < 2100; i++) doOp('p0', 'paint', 420, 123, 2, 1, 0)
    expect(s.paintwork.length).toBe(paintLimit)
    doOp('p0', 'wash')
    expect(s.paintwork).toBe('')
    doOp('p0', 'paint', 420, 123, 2, 1, 0)
    sim.drive()
    sim.tick(17)
    sim.tick(31)
    expect(sim.s.n).toBe(1)
    expect(sim.s.paintwork).toBe('')
  })
  it('keeps prop ownership exclusive, lets every role play and puts the cat down gently', () => {
    const { sim, s, at, doOp } = open(6)
    for (const c of Object.values(s.crew)) {
      at(c.id, propsAt.cat!)
      doOp(c.id, 'grab', 'cat')
      expect(c.held).toBe('cat')
      const other = c.id === 'p1' ? 'p0' : 'p1'
      at(other, propsAt.cat!)
      doOp(other, 'grab', 'cat')
      expect(s.crew[other].held).toBe('')
      doOp(c.id, 'play')
      expect(s.parts.cat.played).toBe(s.t)
      doOp(c.id, 'drop', c.x, 0.9, c.z, 9, 9, 9)
      expect(s.parts.cat.vx).toBe(0)
      for (let i = 0; i < 40; i++) sim.tick(1 / 60)
      expect(s.parts.cat.still).toBe(1)
    }
    for (const k of ['lamp', 'mug', 'blower'] as const) {
      at('p0', propsAt[k]!)
      doOp('p0', 'grab', k)
      doOp('p0', 'play')
      expect(s.parts[k].played).toBe(s.t)
      if (k === 'lamp') expect(s.parts.lamp.lit).toBe(true)
      doOp('p0', 'drop', s.crew.p0.x, 1, s.crew.p0.z, 0, 0, 0)
    }
    for (const p of Object.values(s.parts)) if (kinds[p.k].prop) Object.assign(p, { x: 0, y: 0.93, z: 1.32 })
    expect(verdict(s).faults.some((f) => f.fx === 'launch')).toBe(false)
  })
  it('dries spills and pushes the ball with a directed air burst', () => {
    const { s } = open()
    Object.assign(s.crew.p0, { x: 0, z: 4, yaw: 0, pitch: -0.72 })
    Object.assign(s.parts.ball, { x: 0, y: 0.1, z: 2.3 })
    s.puddles = [
      { x: 0, z: 2.3, k: 'oil', r: 0.3 },
      { x: 3, z: 3, k: 'cool', r: 0.25 },
    ]
    act(s, 'p0', ['grab', 'blower'])
    act(s, 'p0', ['play'])
    expect(s.puddles.map((p) => p.k)).toEqual(['cool'])
    expect(s.parts.ball.vz).toBeLessThan(-2)
  })
})
