import { it, expect, describe } from 'vitest'
import { plan, parse } from '../design'
import { make } from '../engine'
import { armTarget, at, aerial, line, waypoints, type Point } from './course'
import { kitKeys, type Machine } from './machines'
import { prepare } from './rig'
import { Trial, keys } from './trial'

const machines: Machine[] = ['car', 'flyer', 'suit', ...kitKeys]
function play(kind: Machine, design = plan(kind, 'demo')) {
  const body = design.board.parts.find((p) => p.kind === kind)!
  const test = Trial.launch(design.board, body.id)
  if (typeof test === 'string') throw Error(test)
  return test
}
function press(t: Trial, button: number, frames = 1) {
  while (frames-- > 0) {
    t.input(button)
    t.step()
  }
}
const { w, s, a, d, up, down, space } = keys

describe('proving ground', () => {
  it.each(machines)(
    'launches a %s from a saved demo without flipping bench switches or making edits',
    (kind: Machine) => {
      const bp = plan(kind, 'demo')
      const saved = parse(bp, 'sci')!
      const test = play(kind, saved)
      expect(test.rig.power).toBeGreaterThan(900)
      expect(bp).toEqual(saved)
      expect(test.step()).toBe(false)
      press(test, w, 60)
      expect(test.state.t).toBeCloseTo(1)
      expect(test.state.energy).toBeLessThan(100)
      expect(test.state.heat).toBeGreaterThan(22)
      expect(bp).toEqual(saved)
    },
  )
  it('checks the actual drive chain, ignition, lift and clearance', () => {
    const bp = plan('drone', 'demo')
    const p = bp.board.parts
    const body = p.find((q) => q.kind === 'drone')!
    expect(typeof prepare(bp.board, -2)).toBe('string')
    body.value = 800
    expect(prepare(bp.board, body.id)).toMatch(/heavy/)
    body.value = 10
    p[0].on = false
    expect(prepare(bp.board, body.id)).toMatch(/power/)
    p[0].on = true
    p[0].mount = p[1].mount
    expect(prepare(bp.board, body.id)).toMatch(/Overlapping/)
    bp.board.wires.pop()
    expect(prepare(bp.board, body.id)).toMatch(/Shaft/)
  })
  it('accounts for motor governor, mass, mounting height, braking and a powered cooler', () => {
    const bp = plan('car', 'demo')
    const car = bp.board.parts.find((q) => q.kind === 'car')!
    const fast = play('car')
    const load = make('beam', 91, 0, 0)
    load.mount = { x: 2.25, z: 0, turn: 0, parent: car.id }
    bp.board.parts.push(load)
    const fan = make('cooler', 92, 0, 0)
    fan.mount = { x: 1, z: 0, turn: 0, parent: load.id }
    bp.board.parts.push(fan)
    bp.board.wires.push({ from: 1, out: 0, to: fan.id, input: 0 })
    const reinforced = play('car', bp)
    expect(reinforced.rig.armor).toBeGreaterThan(1)
    expect(reinforced.rig.mass).toBeGreaterThan(fast.rig.mass)
    expect(reinforced.rig.cy).toBeGreaterThan(fast.rig.cy)
    expect(reinforced.rig.cx).toBeGreaterThan(fast.rig.cx)
    car.value = 540
    bp.board.parts.find((q) => q.kind === 'dial')!.value = 68
    const slow = play('car', bp)
    expect(slow.rig.power).toBeLessThan(fast.rig.power)
    for (const t of [slow, fast, reinforced]) press(t, w, 190)
    expect(fast.state.speed).toBeGreaterThan(slow.state.speed)
    expect(fast.state.heat).toBeGreaterThan(reinforced.state.heat)
    press(fast, space, 60)
    expect(fast.state.speed).toBe(0)
  })
  it('hits a barrier, detaches a module on impact and fails when out of battery', () => {
    const t = play('car')
    press(t, w, 365)
    expect(t.state.progress).toBe(1)
    expect(t.state.z).toBeLessThan(33)
    expect(t.state.integrity).toBeLessThan(100)
    expect(t.state.lostAt).toBeGreaterThan(0)
    expect(t.rig.mass).toBeLessThan(t.initial.mass)
    t.state.energy = 0.001
    press(t, w)
    expect(t.state.result).toBe('flat')
    expect(t.step()).toBe(false)
  })
  it('uses buoyancy in a sub, and overloads a hot drive', () => {
    const bp = plan('sub', 'demo')
    bp.board.parts.find((p) => p.kind === 'sub')!.value = 175
    const t = play('sub', bp)
    press(t, w, 75)
    expect(t.state.y).toBeLessThan(-1)
    press(t, up, 60)
    expect(t.state.vy).toBeGreaterThan(0)
    t.state.integrity = 0.01
    t.state.heat = 120
    press(t, w)
    expect(t.state.result).toBe('damage')
  })
  it('moves a robotic arm, grips, refuses wrong drops and sorts the supply', () => {
    const t = play('arm')
    press(t, space)
    expect(t.state.held).toBe(false)
    const st = t.state
    for (let i = 0; i < 1200 && !st.result; i++) {
      const dest = armTarget(st.progress, st.held)
      const spin = Math.atan2(dest.x, dest.z) - st.yaw,
        extend = Math.hypot(dest.x, dest.z) - st.reach
      const cmd = (spin > 0.05 ? d : spin < -0.05 ? a : 0) | (extend > 0.1 ? w : extend < -0.1 ? s : 0)
      press(t, cmd || space)
    }
    expect(st.result).toBe('pass')
  })
  it('controls lane and line speed including hold and rejects', () => {
    const t = play('factory')
    press(t, w, 30)
    const belt = t.state.belt
    press(t, space, 60)
    expect(t.state.belt).toBe(belt)
    press(t, 0, 90)
    expect(t.state.sent).toBe(1)
    expect(t.state.progress).toBe(0)
    for (let i = 0; i < 1500 && !t.state.result; i++) {
      const dir = line[t.state.sent % line.length] - t.state.lane
      press(t, i % 2 === 0 ? 0 : dir > 0 ? d : dir < 0 ? a : 0)
    }
    expect(t.state.result).toBe('pass')
  })
  it('requires another approach after a hard landing', () => {
    const t = play('rocket')
    Object.assign(t.state, { progress: 1, y: 0.2, vy: -9 })
    press(t, s, 12)
    press(t, 0, 30)
    expect(t.state.hardLanding).toBe(true)
    expect(t.state.result).toBe('')
  })
  it('climbs and lands the rocket', () => {
    const t = play('rocket')
    for (let i = 0; i < 1800 && !t.state.result; i++) {
      const x = t.state.x + t.state.speed
      const trim = x > 0.5 ? a : x < -0.5 ? d : 0
      press(t, (t.state.progress ? 0 : w) | trim)
    }
    expect(t.state.result, JSON.stringify(t.state)).toBe('pass')
    expect(t.state.y).toBe(0)
  })
  it('completes the strength course with two jumps and two pushes', () => {
    const t = play('suit')
    let jumped = 0
    for (let i = 0; i < 1600 && !t.state.result; i++) {
      const z = t.state.z
      const jump = (jumped === 0 && z > 5.6) || (jumped === 1 && z > 30)
      if (jump) jumped++
      press(t, z >= 64 ? 0 : w | (jump ? space : 0))
    }
    expect(t.state.pushed).toBe(48)
    expect(t.state.result).toBe('pass')
  })
  it.each(['car', 'rover', 'drone', 'flyer', 'sub', 'robot'] as const)(
    'can finish the %s course using only the controls',
    (kind: Machine) => {
      const t = play(kind)
      const route =
        kind === 'robot'
          ? [
              at(0, 10),
              at(14, 10),
              at(15, 24),
              at(-5, 24),
              at(-5, 36),
              at(-14, 36),
              at(-15, 14),
              at(-12.3, 12),
              at(-12.3, 3),
              at(0, 0),
            ]
          : waypoints(kind)
      const st = t.state
      let i = 0
      for (let n = 0; n < 5200 && !st.result; n++) {
        const mark: Point = route[i]
        const diff = Math.atan2(mark.x - st.x, mark.z - st.z) - st.yaw
        const turn = Math.atan2(Math.sin(diff), Math.cos(diff))
        const dist = Math.hypot(mark.x - st.x, mark.z - st.z)
        const max = kind === 'robot' ? 4.3 : kind === 'rover' ? 6 : 9
        const last = i === route.length - 1
        const limit = Math.min(max, Math.max(1, dist * (last || kind === 'robot' ? 0.82 : 2)))
        let cmd = Math.abs(turn) > 0.055 ? (turn > 0 ? d : a) : 0
        if (dist < 1.4 && kind === 'robot' && !last) i++
        if (kind !== 'robot') i = st.progress
        if ((dist < 1.3 && (last || kind === 'robot')) || st.speed > limit + 0.7 || Math.abs(turn) > 0.73)
          cmd |= space
        else if (st.speed < limit) cmd |= w
        if (aerial(kind)) {
          const dy = mark.y - st.y - st.vy * 0.3
          cmd |= dy > 0.16 ? up : dy < -0.16 ? down : 0
        }
        press(t, cmd)
      }
      expect(st.result, JSON.stringify(st)).toBe('pass')
    },
  )
})
