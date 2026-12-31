import { make, type Board, type Part, type Readings } from './engine'
import { fitExample } from './fittings'
import { kitMap, kits, type Kit } from './field/machines'

export type Project = {
  name: string
  brief: string
  steps: string[]
  sci?: boolean
  build: () => Board
  done: (board: Board, r: Readings) => boolean
}

// Parts are placed in the same world coordinates as a hand-built circuit.
// Keep the project tests based on measured outputs, independent of part ids.
function builder() {
  const board: Board = { parts: [], wires: [] }
  function part(kind: string, x: number, y: number, value?: number, on?: boolean) {
    const p = make(kind, board.parts.length + 1, x, y)
    if (value != null) p.value = value
    if (on != null) p.on = on
    board.parts.push(p)
    return p
  }
  function link(a: Part, b: Part, input = 0, out = 0) {
    board.wires.push({ from: a.id, out, to: b.id, input })
  }
  return { board, part, link }
}

const parts = (b: Board, kind: string) => b.parts.filter((p) => p.kind === kind)
const live = (b: Board, r: Readings, kind: string) =>
  parts(b, kind).some((p) => r[p.id]?.active && !r[p.id].warn)

function motorProject(kind: Kit): Project {
  return {
    name: kits[kind].name,
    brief: 'Deliver 1 kW to the chassis. ' + kits[kind].task,
    steps: [
      'Connect the motor shaft and the brake.',
      'Set the throttle to 90% and press Run.',
      'Try Field test. Adjust mass and power to improve your time.',
    ],
    build() {
      const { board, part, link } = builder()
      const power = part('battery', -288, -155, 48),
        dial = part('dial', -288, 35, 0)
      const fan = part('cooler', 0, -190),
        motor = part('motor', 0, 0),
        brake = part('button', 0, 190)
      const body = part(kind, 288, 78)
      const layout = [
        [-3, -1.5],
        [0, 1.5],
        [3, -1.5],
        [0, -1.5],
        [-3, 1.5],
      ]
      body.mount = { x: 0, z: 0, turn: 0 }
      layout.forEach(([x, z], i) => (board.parts[i].mount = { parent: body.id, x, z, turn: 0 }))
      link(power, fan)
      link(power, motor)
      link(dial, motor, 1)
      link(brake, body, 1)
      link(motor, body)
      return board
    },
    done: (b, r) => parts(b, kind).some((p) => Math.abs(r[p.id]?.out[0] ?? 0) >= 1000),
  }
}

function rig(kind: 'suit' | 'flyer') {
  const { board, part, link } = builder()
  const battery = part('battery', -448, -180)
  const fan = part('cooler', 0, -180)
  const enable = part('switch', -224, -90)
  const source = part('core', 224, -90)
  const lift = part('dial', -448, 0, 0)
  const body = part(kind, 448, 0)
  link(battery, fan)
  link(fan, source, 1)
  link(enable, source)
  link(source, body)
  link(lift, body, 1)
  if (kind === 'flyer') {
    const cruise = part('dial', -224, 90, 20)
    const brake = part('button', 224, 180)
    link(cruise, body, 2)
    link(brake, body, 3)
  } else for (const p of board.parts) p.y += 90
  fitExample(kind, board.parts)
  return board
}

export const projects: Record<string, Project> = {
  ...kitMap(motorProject),
  chip: {
    name: 'One-bit adder',
    brief: 'Build the smallest piece of a calculator. Add two bits and light the carry lamp.',
    steps: [
      'Turn on the upper switch. XOR lights the sum lamp.',
      'Turn on the lower switch too. Both inputs now equal one.',
      'Look for a dark sum and a lit carry. Binary 10 means two.',
    ],
    build() {
      const { board, part, link } = builder()
      const a = part('switch', -405, -144),
        b = part('switch', -405, 144)
      const sum = part('xor', -135, -144),
        carry = part('and', -135, 144)
      const supply = part('battery', 135, 0)
      const top = part('lamp', 405, -144),
        bottom = part('lamp', 405, 144)
      for (const gate of [sum, carry]) {
        link(a, gate)
        link(b, gate, 1)
      }
      link(supply, top)
      link(supply, bottom)
      link(sum, top, 1)
      link(carry, bottom, 1)
      return board
    },
    done(b, r) {
      const lamps = parts(b, 'lamp')
      const driven = (kind: string, on: boolean) =>
        lamps.some(
          (p) =>
            b.wires.some(
              (w) =>
                w.to === p.id && w.input === 1 && b.parts.some((n) => n.id === w.from && n.kind === kind),
            ) &&
            r[p.id]?.active === on &&
            !r[p.id].warn,
        )
      return live(b, r, 'and') && driven('xor', false) && driven('and', true)
    },
  },
  clock: {
    name: 'Digital clock',
    brief: 'Make seconds carry into minutes and hours. The clock rolls over at midnight.',
    steps: [
      'Turn on Run at the oscillator.',
      'Watch the rightmost digits advance by three.',
      'Try 10 Hz to see minutes advance faster. Return to 1 Hz for real time.',
    ],
    build() {
      const { board, part, link } = builder()
      const osc = part('pulse', -448, 90, 1, false),
        sec = part('counter', -224, 180, 60)
      const min = part('counter', 0, 90, 60),
        hour = part('counter', 224, 0, 24)
      const power = part('battery', 224, -180, 5),
        screen = part('display', 448, 180)
      link(osc, sec)
      link(sec, min, 0, 1)
      link(min, hour, 0, 1)
      link(power, screen)
      link(hour, screen, 1)
      link(min, screen, 2)
      link(sec, screen, 3)
      fitExample('clock', board.parts)
      return board
    },
    done: (b, r) =>
      parts(b, 'display').some((p) => {
        const d = r[p.id]
        return d?.active && /^\d\d:\d\d:\d\d$/.test(d.label) && Number(d.label.replaceAll(':', '')) >= 3
      }),
  },
  alarm: {
    name: 'Latching alarm',
    brief: 'Detect motion while armed. Keep the alarm on after the intruder leaves.',
    steps: [
      'Turn on the arming switch.',
      'Toggle Simulate on the sensor and then turn it off.',
      'The latch holds the alarm. Press the button to reset it.',
    ],
    build() {
      const { board, part, link } = builder()
      const armed = part('switch', -405, -170),
        sensor = part('sensor', -405, 10)
      const trigger = part('and', -135, -126),
        reset = part('button', -135, 62)
      const latch = part('latch', 135, -120),
        power = part('battery', 135, 114)
      const alarm = part('siren', 405, -120),
        lamp = part('lamp', 405, 114)
      link(armed, trigger)
      link(sensor, trigger, 1)
      link(trigger, latch)
      link(reset, latch, 1)
      for (const output of [alarm, lamp]) {
        link(power, output)
        link(latch, output, 1)
      }
      fitExample('alarm', board.parts)
      return board
    },
    done: (b, r) => live(b, r, 'siren') && live(b, r, 'latch') && !live(b, r, 'sensor'),
  },
  camera: {
    name: 'Camera network',
    brief: 'Connect two simulated security cameras to one monitor. Detect motion on channel 2.',
    steps: [
      'Set the monitor channel to 2.',
      'Toggle Simulate on the lower sensor.',
      'Try a duplicate camera address, then restore unique channels.',
    ],
    build() {
      const { board, part, link } = builder()
      const power = part('battery', -405, -90),
        sensor = part('sensor', -405, 180)
      const a = part('camera', -135, 0, 1),
        b = part('camera', -135, 180, 2)
      const bus = part('router', 135, -90),
        screen = part('monitor', 405, -180, 1)
      for (const p of [a, b, bus, screen]) link(power, p)
      link(sensor, b, 1)
      link(a, bus, 1)
      link(b, bus, 2)
      link(bus, screen, 1)
      fitExample('camera', board.parts)
      return board
    },
    done: (b, r) =>
      parts(b, 'monitor').some((p) => p.value === 2 && r[p.id]?.out[0] === 1 && r[p.id].out[1] === 1) &&
      parts(b, 'router').some((p) => r[p.id]?.out[1] >= 2),
  },
  car: {
    name: 'Electric roadster',
    brief: 'Power an electric motor and accelerate the car past 5 m/s.',
    steps: [
      'Raise the throttle dial to 70% or more.',
      'Watch the speed rise past 5 m/s.',
      'Tap the brake button. Use the switch for reverse.',
    ],
    build() {
      const { board, part, link } = builder()
      const supply = part('battery', -405, -170, 48),
        throttle = part('dial', -405, 0, 0),
        reverse = part('switch', -405, 170)
      const motor = part('motor', -135, -60),
        brake = part('button', -135, 128)
      const car = part('car', 135, 50),
        dash = part('display', 405, -90, 1)
      const power = part('battery', 135, -130, 5)
      link(supply, motor)
      link(throttle, motor, 1)
      link(reverse, motor, 2)
      link(motor, car)
      link(brake, car, 1)
      link(power, dash)
      link(car, dash, 1)
      fitExample('car', board.parts)
      return board
    },
    done: (b, r) => parts(b, 'car').some((p) => (r[p.id]?.scene?.speed ?? 0) >= 5),
  },
  core: {
    name: 'Fusion bench',
    sci: true,
    brief: 'Start a fictional fusion source with active cooling. Deliver 48 V without overheating.',
    steps: [
      'Turn on the ignition switch.',
      'Turn the fan dial above 70% and watch the heat stabilize.',
      'Check for 48 V on the meter. Try changing the power limit.',
    ],
    build() {
      const { board, part, link } = builder()
      const power = part('battery', -405, 0),
        flow = part('dial', -405, 165, 20)
      const fan = part('cooler', -135, 100),
        enable = part('switch', -135, -140)
      const core = part('core', 135, -32),
        meter = part('voltmeter', 405, -140),
        light = part('lamp', 405, 100, 48)
      link(power, fan)
      link(flow, fan, 1)
      link(enable, core)
      link(fan, core, 1)
      link(core, meter)
      link(core, light)
      fitExample('core', board.parts)
      return board
    },
    done: (b, r) =>
      live(b, r, 'core') &&
      parts(b, 'voltmeter').some((p) => r[p.id]?.out[0] >= 47.9) &&
      parts(b, 'cooler').some((p) => r[p.id]?.out[0] >= 0.7),
  },
  suit: {
    name: 'Lift exosuit',
    sci: true,
    brief: 'Power the exosuit and raise a 200 kg payload at least one metre.',
    steps: [
      'Turn on the core with the switch.',
      'Raise the lift dial to 85% or higher.',
      'Try a heavier payload and watch the actuator load.',
    ],
    build: () => rig('suit'),
    done: (b, r) => parts(b, 'suit').some((p) => p.value >= 200 && (r[p.id]?.scene?.height ?? 0) >= 1),
  },
  flyer: {
    name: 'Sky cruiser',
    sci: true,
    brief: 'Take off and travel forward above 5 m. Keep enough lift as you tilt into cruise.',
    steps: [
      'Turn on the ignition switch.',
      'Set the left lift dial to 85%. The right dial sets cruise thrust.',
      'Fly above 5 m with forward speed. Reduce lift to land.',
    ],
    build: () => rig('flyer'),
    done: (b, r) =>
      parts(b, 'flyer').some((p) => (r[p.id]?.scene?.height ?? 0) >= 5 && (r[p.id]?.scene?.speed ?? 0) > 1),
  },
}
