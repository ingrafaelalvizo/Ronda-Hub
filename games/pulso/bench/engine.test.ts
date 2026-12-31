import { describe, expect, it } from 'vitest'
import { catalog, connectable, Engine, make, type Part, type Wire, type Board } from './engine'
import { projects } from './projects'

const tick = 1 / 30
function circuit(...kinds: string[]) {
  const board: Board = { parts: kinds.map((kind, i) => make(kind, i + 1, 0, 0)), wires: [] }
  const engine = new Engine()
  function connect(from: number, to: number, input = 0, out = 0) {
    const wire = { from, to, input, out }
    expect(connectable(board, wire)).toBeUndefined()
    board.wires.push(wire)
  }
  return {
    board,
    connect,
    p: (id: number) => board.parts[id - 1],
    step: (dt = tick) => engine.step(board, dt),
  }
}

function example(key: string) {
  const project = projects[key],
    board = project.build(),
    engine = new Engine()
  const p = (kind: string, i = 0) => board.parts.filter((n) => n.kind === kind)[i]
  const step = (dt = tick) => engine.step(board, dt)
  const read = (kind: string, dt = tick) => step(dt)[p(kind).id]
  return { board, project, p, step, read, done: (dt = tick) => project.done(board, step(dt)) }
}

describe('component library', () => {
  it('creates valid controls, finite readings and no shared mutable defaults', () => {
    const b: Board = { parts: Object.keys(catalog).map((kind, id) => make(kind, id, 0, 0)), wires: [] }
    const original = structuredClone(b)
    const r = new Engine().step(b, tick)
    for (const p of b.parts) {
      const spec = catalog[p.kind]
      expect(Math.max(spec.inputs.length, spec.outputs.length)).toBeLessThanOrEqual(4)
      if (spec.knob) {
        expect(p.value).toBeGreaterThanOrEqual(spec.knob[1])
        expect(p.value).toBeLessThanOrEqual(spec.knob[2])
      }
      expect(r[p.id].out).toHaveLength(spec.outputs.length)
      expect(r[p.id].out.every(Number.isFinite)).toBe(true)
    }
    expect(b).toEqual(original)
  })
  it('rejects self-wires, cross-domain links, occupied pins and ambiguous loops', () => {
    const { board, connect } = circuit(
      'battery',
      'lamp',
      'resistor',
      'capacitor',
      'not',
      'and',
      'latch',
      'camera',
      'router',
      'motor',
      'car',
      'car',
    )
    const invalid = (from: number, to: number, input = 0, out = 0) =>
      expect(connectable(board, { from, to, input, out })).toBeTruthy()
    invalid(1, 1)
    invalid(1, 2, 1)
    invalid(8, 9, 0)
    invalid(1, 3, 0, 5)
    invalid(999, 3)
    connect(3, 4)
    invalid(4, 3)
    connect(1, 3)
    invalid(1, 3)
    connect(5, 6)
    invalid(6, 5)
    connect(6, 7)
    connect(7, 5)
    connect(8, 9, 1)
    connect(10, 11)
    invalid(10, 12)
  })
  it('ignores bad imported wires and keeps mutated settings finite', () => {
    const { board, p, step } = circuit('battery', 'led', 'display', 'resistor', 'capacitor')
    p(1).value = Infinity
    p(3).value = 105
    p(4).value = 0
    board.wires.push(
      { from: 10, out: 8, to: 1, input: 0 },
      { from: 1, out: 0, to: 3, input: 0 },
      { from: 4, out: 0, to: 5, input: 0 },
      { from: 5, out: 0, to: 4, input: 0 },
    )
    expect(() => step()).not.toThrow()
    expect(step()[3].label).toBe('0.000')
  })
})

describe('DC branches', () => {
  it('applies Ohm’s law to a series resistor and LED with a forward drop', () => {
    const { connect, p, step } = circuit('battery', 'resistor', 'led', 'voltmeter')
    p(1).value = 5
    connect(1, 2)
    connect(2, 3)
    connect(2, 4)
    const r = step()
    expect(r[1].out[1]).toBeCloseTo(3 / 230, 4)
    expect(r[2].out[1]).toBeCloseTo(3000 / 230, 2)
    expect(r[3].active).toBe(true)
    expect(r[3].warn).toBeUndefined()
    expect(r[4].out[0]).toBeCloseTo(2 + 30 / 230, 3)
    p(1).value = 1
    expect(step()[3].active).toBe(false)
    p(1).value = 48
    expect(step()[3].warn).toBeTruthy()
  })
  it('sums branch currents and limits the source voltage on overload', () => {
    const { p, connect, step } = circuit('battery', 'lamp', 'lamp', 'motor', 'dial')
    connect(1, 2)
    connect(1, 3)
    connect(1, 4)
    connect(5, 4, 1)
    p(5).value = 0
    expect(step()[1].out[1]).toBeCloseTo(8 / 12, 3)
    p(1).value = 48
    p(4).value = 4000
    p(5).value = 100
    const r = step()
    expect(r[1].warn).toBeTruthy()
    expect(r[1].out[0]).toBeLessThan(48)
    expect(r[1].out[1]).toBe(50)
    expect(r[4].out[0]).toBeLessThan(50 * r[1].out[0])
  })
  it('models both capacitor charging and discharge into a load after disconnection', () => {
    const { p, connect, step, board } = circuit('battery', 'resistor', 'capacitor', 'voltmeter', 'lamp')
    p(1).value = 5
    p(2).value = 1000
    p(3).value = 1000
    connect(1, 2)
    connect(2, 3)
    connect(3, 4)
    const v = step(1)[4].out[0]
    expect(v).toBeGreaterThan(3.05)
    expect(v).toBeLessThan(3.2)
    board.wires.shift()
    expect(step()[4].out[0]).toBeCloseTo(v, 2)
    connect(3, 5)
    expect(step(1)[4].out[0]).toBeLessThan(0.01)
  })
  it('switches the load through a relay and dims it through a power driver', () => {
    const { p, connect, step } = circuit('battery', 'switch', 'relay', 'dial', 'driver', 'lamp')
    connect(1, 3)
    connect(2, 3, 1)
    connect(3, 5)
    connect(4, 5, 1)
    connect(5, 6)
    expect(step()[6].active).toBe(false)
    p(2).on = true
    const r = step()
    expect(r[5].out[0]).toBe(6)
    expect(r[6].out[0]).toBe(0.25)
    expect(r[1].out[1] * 12).toBeCloseTo(1, 2)
    p(4).value = 100
    expect(step()[6].out[0]).toBe(1)
  })
})
describe('digital signals', () => {
  it('runs the adder truth table independently of drawing order', () => {
    const { board, p, step, project } = example('chip')
    board.parts.reverse()
    board.wires.reverse()
    for (const [a, b] of [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ]) {
      p('switch').on = !!a
      p('switch', 1).on = !!b
      const r = step()
      expect(r[p('xor').id].out[0]).toBe(a ^ b)
      expect(r[p('and').id].out[0]).toBe(a & b)
      expect(project.done(board, r)).toBe(Boolean(a && b))
    }
  })
  it('counts edges once, divides pulses and resets on command', () => {
    const { connect, p, step } = circuit('button', 'divider', 'counter', 'switch')
    connect(1, 2)
    connect(2, 3)
    connect(4, 3, 1)
    for (let n = 0; n < 6; n++) {
      p(1).on = true
      step(0.3)
      p(1).on = false
      step()
    }
    expect(step()[3].out[0]).toBe(3)
    p(4).on = true
    expect(step()[3].out[0]).toBe(0)
  })
  it('runs the clock, carries the seconds and advances at the selected oscillator rate', () => {
    const { read, p } = example('clock')
    expect(read('display').label).toBe('00:00:00')
    p('pulse').on = true
    expect(read('display', 59).label).toBe('00:00:59')
    expect(read('display', 1).label).toBe('00:01:00')
    p('pulse').value = 10
    expect(read('display', 3.2).label).toBe('00:01:32')
    p('pulse').on = false
    expect(read('display', 1).label).toBe('00:01:32')
  })
  it('filters short pulses with a delay and a threshold detector', () => {
    const { connect, p, step } = circuit('switch', 'timer', 'sensor', 'or', 'not')
    connect(1, 2)
    connect(2, 3, 0, 1)
    connect(2, 4)
    connect(3, 4, 1)
    connect(4, 5)
    p(1).on = true
    expect(step(0.4)[5].active).toBe(true)
    expect(step(0.2)[5].active).toBe(false)
    expect(step(0.4)[2].active).toBe(true)
    p(1).on = false
    expect(step()[2].out).toEqual([0, 0])
  })
  it('holds the alarm after motion ends and clears it on reset', () => {
    const { p, done, read } = example('alarm')
    p('sensor').on = true
    expect(read('siren').active).toBe(false)
    p('switch').on = true
    expect(read('siren').active).toBe(true)
    expect(done()).toBe(false)
    p('sensor').on = false
    expect(done()).toBe(true)
    p('button').on = true
    expect(read('siren').active).toBe(false)
    p('button').on = false
    expect(read('siren').active).toBe(false)
  })
  it('routes only the selected channel and detects address conflicts', () => {
    const { p, done, read } = example('camera')
    p('sensor').on = true
    expect(read('monitor').out).toEqual([0, 1])
    p('monitor').value = 2
    expect(done()).toBe(true)
    p('camera').value = 2
    expect(read('router').warn).toBeTruthy()
    expect(read('monitor').out).toEqual([0, 0])
    p('camera').value = 1
    expect(done()).toBe(true)
  })
})

describe('motion and heat', () => {
  it('accelerates under load, coasts, brakes and changes direction', () => {
    const { p, read, done } = example('car')
    p('dial').value = 85
    expect(done(5)).toBe(true)
    const v = read('car').scene!.speed
    p('dial').value = 0
    const coast = read('car', 1).scene!.speed
    expect(coast).toBeLessThan(v)
    expect(coast).toBeGreaterThan(0)
    p('button').on = true
    expect(read('car', 2).scene!.speed).toBe(0)
    p('button').on = false
    p('dial').value = 95
    p('switch').on = true
    expect(read('car', 2).scene!.speed).toBeLessThan(0)
  })
  it('an identical drive accelerates the heavier body more slowly', () => {
    const a = example('car'),
      b = example('car')
    a.p('dial').value = b.p('dial').value = 100
    b.p('car').value = 800
    expect(a.read('car', 2).scene!.speed).toBeGreaterThan(b.read('car', 2).scene!.speed)
  })
  it('cuts out on heat and recovers when cooled', () => {
    const { p, read, done } = example('core')
    p('switch').on = true
    p('dial').value = 0
    expect(read('core', 10).warn).toBe('Cooling down')
    expect(read('voltmeter').out[0]).toBe(0)
    p('dial').value = 100
    expect(done(4)).toBe(true)
    expect(read('core').scene!.heat).toBeLessThan(55)
  })
  it('lifts a payload, saturates at the force limit and reacts to voltage loss', () => {
    const { p, read, done } = example('suit')
    p('switch').on = true
    p('dial').value = 85
    expect(done(3)).toBe(true)
    p('suit').value = 800
    // Residual lift slows the fall. At 2.31 m/s² it needs just over
    // one second to settle from the commanded height.
    expect(read('suit', 1.2).warn).toBe('Too heavy')
    expect(read('suit').scene!.height).toBe(0)
    p('suit').value = 150
    p('switch').on = false
    expect(read('suit', 2).scene!.height).toBe(0)
  })
  it('needs sufficient power to lift off, advances in flight and returns to ground', () => {
    const { p, read, done } = example('flyer')
    p('switch').on = true
    p('dial').value = 85
    p('core').value = 5
    expect(read('core').warn).toBe('Power limit')
    expect(read('flyer', 3).scene!.height).toBe(0)
    p('core').value = 80
    expect(done(4)).toBe(true)
    expect(read('flyer').scene!.x).toBeGreaterThan(0)
    p('dial').value = 0
    const parked = read('flyer', 6)
    expect(parked.scene!.height).toBe(0)
    expect(parked.out[2]).toBe(0)
  })
})
// The same geometry as the wire painter. Leave breathing room around
// unconnected parts even on the fully wired reference boards.
function cableClearance(a: Part, b: Part, w: Wire, obstacle: Part) {
  const offsets = [[], [0], [-14, 14], [-26, 0, 26], [-36, -12, 12, 36]]
  const x0 = a.x + 82,
    x1 = b.x - 82
  const y0 = a.y + offsets[catalog[a.kind].outputs.length][w.out]
  const y1 = b.y + offsets[catalog[b.kind].inputs.length][w.input]
  const d = Math.max(46, Math.abs(x1 - x0) * 0.45)
  let clearance = Infinity
  for (let step = 0; step <= 100; step++) {
    const u = step / 100,
      v = 1 - u
    const x = v ** 3 * x0 + 3 * u * v * v * (x0 + d) + 3 * v * u * u * (x1 - d) + u ** 3 * x1
    const y = (v ** 3 + 3 * u * v * v) * y0 + (3 * v * u * u + u ** 3) * y1
    clearance = Math.min(clearance, Math.max(Math.abs(obstacle.x - x) - 82, Math.abs(obstacle.y - y) - 58))
  }
  return clearance
}

for (const [key, project] of Object.entries(projects)) {
  it(key + ' is a valid, unsolved and editable example with clear wire routes', () => {
    const board = project.build()
    const e = new Engine()
    const r = e.step(board, 1)
    expect(project.done(board, r)).toBe(false)
    expect(project.build()).toEqual(board)
    const nodes = new Map(board.parts.map((p) => [p.id, p]))
    expect(nodes.size).toBe(board.parts.length)
    for (const p of board.parts) {
      if (!project.sci) expect(catalog[p.kind].sci).not.toBe(true)
      expect(Math.abs(p.x) + 82).toBeLessThanOrEqual(530)
      expect(Math.abs(p.y) + 58).toBeLessThanOrEqual(275)
      for (const q of board.parts)
        if (q !== p) {
          expect(Math.abs(p.x - q.x) >= 224 || Math.abs(p.y - q.y) >= 158).toBe(true)
        }
    }
    const partial: Board = { parts: board.parts, wires: [] }
    for (const w of board.wires) {
      expect(connectable(partial, w)).toBeUndefined()
      partial.wires.push(w)
      const a = nodes.get(w.from)!,
        b = nodes.get(w.to)!
      for (const p of board.parts) {
        if (p !== a && p !== b) expect(cableClearance(a, b, w, p)).toBeGreaterThan(8)
      }
    }
  })
}

it('isolates instances, protects the next frame from consumers and forgets deleted components', () => {
  const { board, p, step } = example('clock')
  p('pulse').on = true
  const r = step(2)
  r[p('counter').id].out[0] = 987
  expect(step()[p('counter').id].out[0]).toBe(2)
  expect(new Engine().step(board, tick)[p('counter').id].out[0]).toBe(0)
  const original = board.parts
  board.parts = []
  step()
  board.parts = original
  expect(step()[p('counter').id].out[0]).toBe(0)
})
