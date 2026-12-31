import { ambient, motion } from './motion'
import { kitMap, kits, kitSpecs } from './field/machines'
import { dark, distribute, saturate, type Feed, type Sample } from './power'

export type World = 'real' | 'sci'
import type { Mount } from './fittings'
export type Part = {
  id: number
  kind: string
  x: number
  y: number
  value: number
  on: boolean
  mount?: Mount
}
export type Wire = { from: number; out: number; to: number; input: number }
export type Board = { parts: Part[]; wires: Wire[] }
export type Spec = {
  label: string
  group: string
  info: string
  inputs: string[]
  outputs: string[]
  sci?: boolean
  knob?: [label: string, min: number, max: number, step: number, unit: string]
  toggle?: string
}

export type Scene = {
  x: number
  speed: number
  height: number
  angle: number
  rpm: number
  heat: number
  energy: number
}
export type Reading = { out: number[]; active: boolean; label: string; warn?: string; scene?: Scene }
export type Readings = Record<number, Reading>

export function portType(name: string) {
  switch (name) {
    case 'Power':
      return 'power'
    case 'Video':
      return 'video'
    case 'LAN':
      return 'lan'
    case 'Shaft':
      return 'shaft'
    default:
      return 'signal'
  }
}

export const catalog: Record<string, Spec> = {
  battery: {
    label: 'Battery',
    group: 'Power',
    info: 'Adjustable DC source with a 50 A current limit. Power ports share a common return.',
    inputs: [],
    outputs: ['Power', 'Amps'],
    knob: ['Voltage', 1, 48, 1, 'V'],
    toggle: 'Supply',
  },
  resistor: {
    label: 'Resistor',
    group: 'Power',
    info: 'Limits current in a series branch. Connect between supply and LED.',
    inputs: ['Power'],
    outputs: ['Power', 'mA'],
    knob: ['Resistance', 10, 5000, 10, 'Ω'],
  },
  capacitor: {
    label: 'Capacitor',
    group: 'Power',
    info: 'Stores charge. Feed through a resistor and connect a load to watch the voltage decay.',
    inputs: ['Power'],
    outputs: ['Power', 'Volts'],
    knob: ['Capacitance', 100, 50000, 100, 'µF'],
  },
  relay: {
    label: 'Relay',
    group: 'Power',
    info: 'A high signal closes the contacts and passes power to the load.',
    inputs: ['Power', 'Gate'],
    outputs: ['Power', 'Closed'],
  },
  driver: {
    label: 'PWM driver',
    group: 'Power',
    info: 'Scales the output voltage with a 0–1 control signal. Try a dial and lamp.',
    inputs: ['Power', 'Duty'],
    outputs: ['Power'],
    knob: ['Drive limit', 5, 100, 5, '%'],
  },
  voltmeter: {
    label: 'Voltmeter',
    group: 'Power',
    info: 'Reads the voltage of a branch without drawing significant current.',
    inputs: ['Power'],
    outputs: ['Volts'],
  },
  switch: {
    label: 'Switch',
    group: 'Controls',
    info: 'Toggle a logic signal between 0 and 1. Control a relay to switch power.',
    inputs: [],
    outputs: ['State'],
    toggle: 'Switch',
  },
  button: {
    label: 'Push button',
    group: 'Controls',
    info: 'Produces a high signal when pressed. Use it to reset a latch or advance a counter.',
    inputs: [],
    outputs: ['Press'],
    toggle: 'Press',
  },
  dial: {
    label: 'Dial',
    group: 'Controls',
    info: 'Turn the knob to send an analog control signal from 0 to 1.',
    inputs: [],
    outputs: ['Level'],
    knob: ['Level', 0, 100, 1, '%'],
  },
  sensor: {
    label: 'Sensor',
    group: 'Controls',
    info: 'Trips when the measured signal reaches the threshold. Toggle to simulate a detection.',
    inputs: ['Sense'],
    outputs: ['Trip'],
    knob: ['Threshold', 0.1, 100, 0.1, ''],
    toggle: 'Simulate',
  },
  and: {
    label: 'AND',
    group: 'Logic',
    info: 'High only when both inputs are high. Logic blocks use an internal rail.',
    inputs: ['A', 'B'],
    outputs: ['Both'],
  },
  or: {
    label: 'OR',
    group: 'Logic',
    info: 'High if either or both inputs are high. Signals at 0.5 or above count as high.',
    inputs: ['A', 'B'],
    outputs: ['Either'],
  },
  xor: {
    label: 'XOR',
    group: 'Logic',
    info: 'High for exactly one high input. This is the sum bit of a half adder.',
    inputs: ['A', 'B'],
    outputs: ['Sum'],
  },
  not: {
    label: 'NOT',
    group: 'Logic',
    info: 'Inverts a digital signal. Low becomes high and high becomes low.',
    inputs: ['In'],
    outputs: ['Out'],
  },
  latch: {
    label: 'SR latch',
    group: 'Logic',
    info: 'Set stores a high bit until Reset clears it. Reset takes priority.',
    inputs: ['Set', 'Reset'],
    outputs: ['Q', 'Not Q'],
  },
  pulse: {
    label: 'Oscillator',
    group: 'Timing',
    info: 'Generates a square wave. Wire Enable to gate the clock, or leave it free to run.',
    inputs: ['Enable'],
    outputs: ['Clock'],
    knob: ['Rate', 0.1, 10, 0.1, 'Hz'],
    toggle: 'Run',
  },
  timer: {
    label: 'Delay',
    group: 'Timing',
    info: 'Turns high after its input stays high for the selected interval.',
    inputs: ['In'],
    outputs: ['Done', 'Fill'],
    knob: ['Delay', 0.1, 30, 0.1, 's'],
  },
  counter: {
    label: 'Counter',
    group: 'Timing',
    info: 'Counts rising clock edges. On rollover, Carry pulses the next counter.',
    inputs: ['Clock', 'Reset'],
    outputs: ['Count', 'Carry'],
    knob: ['Rollover', 2, 100, 1, ''],
  },
  divider: {
    label: 'Divider',
    group: 'Timing',
    info: 'Sends one pulse for every N rising edges of the clock.',
    inputs: ['Clock', 'Reset'],
    outputs: ['Pulse'],
    knob: ['Divide by', 2, 60, 1, ''],
  },
  led: {
    label: 'LED',
    group: 'Outputs',
    info: 'Lights above 2 V. Try 5 V through a 220 Ω resistor. Check the current readout.',
    inputs: ['Power'],
    outputs: ['Light'],
  },
  lamp: {
    label: 'Lamp',
    group: 'Outputs',
    info: 'A resistive light. Optional Dim accepts a dial or logic bit.',
    inputs: ['Power', 'Dim'],
    outputs: ['Light'],
    knob: ['Rated voltage', 3, 48, 1, 'V'],
  },
  display: {
    label: 'Display',
    group: 'Outputs',
    info: 'Feed a number to A. Connect B and C to show a three-field clock.',
    inputs: ['Power', 'A', 'B', 'C'],
    outputs: [],
    knob: ['Decimals', 0, 3, 1, ''],
  },
  siren: {
    label: 'Siren',
    group: 'Outputs',
    info: 'Sounds when powered and triggered. Adjust the warning pitch.',
    inputs: ['Power', 'Alarm'],
    outputs: ['Sound'],
    knob: ['Pitch', 120, 1200, 20, 'Hz'],
  },
  camera: {
    label: 'Camera',
    group: 'Video',
    info: 'Sends a simulated video channel with optional motion detection. Set a unique address.',
    inputs: ['Power', 'Motion', 'Enable'],
    outputs: ['Video', 'Motion'],
    knob: ['Channel', 1, 16, 1, ''],
  },
  router: {
    label: 'Video hub',
    group: 'Video',
    info: 'Combines up to three camera feeds onto a simulated local bus. Duplicate channels conflict.',
    inputs: ['Power', 'Video', 'Video', 'Video'],
    outputs: ['LAN', 'Feeds'],
  },
  monitor: {
    label: 'Monitor',
    group: 'Video',
    info: 'Select a camera on the local bus. Motion can trigger an alarm or a recorder light.',
    inputs: ['Power', 'LAN'],
    outputs: ['Motion', 'Link'],
    knob: ['Channel', 1, 16, 1, ''],
  },
  motor: {
    label: 'Motor',
    group: 'Motion',
    info: 'Turns electrical power into shaft power. Connect Throttle to a dial and Shaft to a machine.',
    inputs: ['Power', 'Throttle', 'Reverse'],
    outputs: ['Shaft', 'RPM'],
    knob: ['Rated power', 100, 4000, 100, 'W'],
  },
  car: {
    label: 'Electric car',
    group: 'Motion',
    info: 'Drive the wheels with a motor. Mass, drag and braking affect speed and distance.',
    inputs: ['Shaft', 'Brake'],
    outputs: ['Speed', 'Distance'],
    knob: ['Mass', 80, 800, 10, 'kg'],
  },
  ...kitSpecs,
  flywheel: {
    label: 'Flywheel',
    group: 'Motion',
    info: 'Couple a motor shaft to this wheel. A high moment of inertia stores more energy at a given speed and takes longer to spin up.',
    inputs: ['Shaft', 'Brake'],
    outputs: ['RPM', 'Joules'],
    knob: ['Inertia', 0.02, 1, 0.02, 'kg·m²'],
  },
  plate: {
    label: 'Base plate',
    group: 'Structure',
    info: 'Snap a circuit or drive assembly onto this insulated deck. Moving or rotating the deck carries its parts with it.',
    inputs: [],
    outputs: [],
  },
  beam: {
    label: 'Support beam',
    group: 'Structure',
    info: 'Raise a second storey or extend a vehicle frame. Turn with R to align the beam.',
    inputs: [],
    outputs: [],
  },
  block: {
    label: 'Bracket',
    group: 'Structure',
    info: 'Stack brackets to mount instruments above the deck.',
    inputs: [],
    outputs: [],
  },
  cooler: {
    label: 'Cooling fan',
    group: 'Motion',
    info: 'Airflow rises with voltage and the optional Speed signal. Connect Cooling to a core.',
    inputs: ['Power', 'Speed'],
    outputs: ['Cooling', 'RPM'],
    knob: ['Airflow', 10, 100, 5, '%'],
  },
  core: {
    label: 'Fusion core',
    group: 'Frontier',
    sci: true,
    info: 'Fictional 48 V high-power source. Enable with a switch, add a cooling fan and watch the temperature.',
    inputs: ['Enable', 'Cooling'],
    outputs: ['Power', 'Temp', 'Load'],
    knob: ['Output limit', 5, 100, 5, 'kW'],
  },
  suit: {
    label: 'Powered suit',
    group: 'Frontier',
    sci: true,
    info: 'Drive the actuators to lift a load. A heavier payload needs more force.',
    inputs: ['Power', 'Lift'],
    outputs: ['Height', 'Load'],
    knob: ['Payload', 25, 800, 25, 'kg'],
  },
  flyer: {
    label: 'Flying car',
    group: 'Frontier',
    sci: true,
    info: 'Balance lift against weight. Cruise tilts the thrust forward. Brake to slow down.',
    inputs: ['Power', 'Lift', 'Cruise', 'Brake'],
    outputs: ['Altitude', 'Speed', 'Climb'],
    knob: ['Mass', 180, 650, 10, 'kg'],
  },
}

const initial: Record<string, number> = {
  battery: 12,
  resistor: 220,
  capacitor: 4700,
  driver: 100,
  dial: 50,
  sensor: 0.5,
  pulse: 1,
  timer: 1,
  counter: 10,
  divider: 2,
  lamp: 12,
  display: 0,
  siren: 660,
  camera: 1,
  monitor: 1,
  motor: 1800,
  flywheel: 0.1,
  car: 180,
  ...kitMap((k) => kits[k].kg),
  cooler: 100,
  core: 80,
  suit: 200,
  flyer: 320,
}
export function make(kind: string, id: number, x: number, y: number): Part {
  if (!Object.hasOwn(catalog, kind)) throw new RangeError('Unknown part')
  return { id, kind, x, y, value: initial[kind] ?? 0, on: kind === 'battery' || kind === 'pulse' }
}

export function connectable(board: Board, wire: Wire): string | undefined {
  const source = board.parts.find((p) => p.id === wire.from)
  const sink = board.parts.find((p) => p.id === wire.to)
  if (!source || !sink) return 'Part missing'
  if (source === sink) return 'Choose another part'
  const out = catalog[source.kind]?.outputs?.[wire.out],
    input = catalog[sink.kind]?.inputs?.[wire.input]
  if (!out || !input || !Number.isInteger(wire.out) || !Number.isInteger(wire.input)) return 'Port missing'
  if (portType(out) !== portType(input)) return `Connect ${out} to a ${portType(out)} input`
  if (board.wires.some((w) => w.to === wire.to && w.input === wire.input)) return 'Input already connected'
  if (out === 'Shaft' && board.wires.some((w) => w.from === wire.from && w.out === wire.out))
    return 'Shaft already coupled'
  const domain = portType(out)
  if ((domain === 'power' || domain === 'signal') && feedback(board, wire, domain))
    return domain === 'power' ? 'Avoid power loops' : 'Add memory to the loop'
}

const combinational = new Set(['and', 'or', 'xor', 'not', 'sensor'])
const conductors = new Set(['relay', 'driver', 'resistor', 'capacitor'])

// Fan-out is fine on a bus. A mechanical shaft can drive one machine.
// A combinational feedback loop has no unique answer. Stateful devices,
// such as an SR latch or a sensor reading a motor, give feedback a delay.
function feedback(board: Board, wire: Wire, domain: 'power' | 'signal') {
  const chain = domain === 'power' ? conductors : combinational
  const nodes = new Set(board.parts.filter((p) => chain.has(p.kind)).map((p) => p.id))
  if (!nodes.has(wire.from) || !nodes.has(wire.to)) return false
  const next = new Set([wire.to])
  for (const id of next) {
    if (id === wire.from) return true
    for (const edge of board.wires)
      if (edge.from === id && nodes.has(edge.to) && (domain !== 'power' || edge.input === 0))
        next.add(edge.to)
  }
  return false
}

type Memory = {
  kind: string
  prior?: Reading
  elapsed: number
  edge: boolean
  count: number
  trip: boolean
}
const result = (out: number[], active: boolean, label: string, warn?: string): Reading => ({
  out,
  active,
  label,
  ...(warn ? { warn } : {}),
})
const bit = (active: boolean, on = 'High', off = 'Low') => result([Number(active)], active, active ? on : off)
const high = (v: number) => v >= 0.5
const number = (v: number, d = 1) => String(+v.toFixed(d))

function logic(p: Part, read: Sample, m: Memory, dt: number): Reading | undefined {
  const input = () => read(p, 0)
  switch (p.kind) {
    case 'switch':
      return bit(p.on, 'On', 'Off')
    case 'button':
      return bit(p.on, 'Pressed', 'Ready')
    case 'dial':
      return result([p.value / 100], p.value > 0, p.value + '%')
    case 'sensor':
      return bit(p.on || input() >= p.value, 'Detected', 'Clear')
    case 'and':
      return bit(high(input()) && high(read(p, 1)))
    case 'or':
      return bit(high(input()) || high(read(p, 1)))
    case 'xor':
      return bit(high(input()) !== high(read(p, 1)))
    case 'not':
      return bit(!high(input()))
    case 'latch': {
      const set = !high(read(p, 1)) && (high(input()) || !!m.prior?.active)
      return result([+set, +!set], set, set ? 'Latched' : 'Clear')
    }
    case 'timer': {
      m.elapsed = high(input()) ? Math.min(p.value, m.elapsed + dt) : 0
      const done = m.elapsed + 1e-8 >= p.value
      return result([+done, m.elapsed / p.value], done, done ? 'Ready' : number(m.elapsed) + ' s')
    }
    case 'pulse': {
      if (!p.on || !high(read(p, 0, 1))) {
        m.elapsed = m.count = 0
        return bit(false, '', 'Stopped')
      }
      m.elapsed += p.value * dt
      if (m.elapsed >= 1 - 1e-9) {
        m.elapsed = Math.max(0, m.elapsed - 1)
        m.count++
      }
      const up = m.count > 0 && m.elapsed < 0.5 - 1e-9
      return result([+up], up, p.value + ' Hz')
    }
    case 'divider':
    case 'counter': {
      const up = high(input())
      const reset = high(read(p, 1))
      if (reset) m.count = 0
      const tick = up && !m.edge && !reset
      m.edge = up
      if (tick) m.count++
      const carry = tick && m.count >= p.value
      m.count %= p.value
      const divider = p.kind === 'divider'
      return result(
        divider ? [+carry] : [m.count, +carry],
        divider ? carry : m.count > 0,
        m.count + ' / ' + p.value,
      )
    }
  }
}

type Node = { p: Part; links: (Wire | undefined)[]; m: Memory }
function video(p: Part, read: Sample, nodes: Map<number, Node>, powered: boolean): Reading | undefined {
  if (p.kind === 'camera') {
    const live = powered && high(read(p, 2, 1))
    const movement = live && high(read(p, 1))
    return result(
      [live ? p.value : 0, +movement],
      live,
      live ? 'CAM ' + p.value + (movement ? ' · motion' : ' · live') : 'Offline',
    )
  }
  if (p.kind === 'router') {
    let used = 0,
      duplicate = 0,
      feeds = 0
    if (powered)
      for (let i = 1; i <= 3; i++) {
        const channel = read(p, i)
        if (!channel) continue
        const slot = 1 << (channel - 1)
        if (used & slot) duplicate |= slot
        used |= slot
      }
    const mask = used & ~duplicate
    for (let bits = mask; bits; bits >>= 1) feeds += bits & 1
    return result(
      [mask, feeds],
      feeds > 0,
      powered ? feeds + ' active' : 'Offline',
      duplicate ? 'Channel clash' : undefined,
    )
  }
  if (p.kind === 'monitor') {
    const linked = powered && !!(read(p, 1) & (1 << (p.value - 1)))
    const bus = nodes.get(p.id)?.links[1]
    const move =
      linked &&
      !!bus &&
      nodes.get(bus.from)?.links.some((w, i) => {
        if (!i || !w) return false
        const camera = nodes.get(w.from)?.p
        return !!camera && camera.value === p.value && high(read(camera, 1))
      })
    return result(
      [+!!move, +linked],
      linked,
      linked ? 'CAM ' + p.value + (move ? ' · motion' : ' · live') : 'No feed',
      powered && !linked ? 'Check channel' : undefined,
    )
  }
}

function instrument(p: Part, read: Sample, links: (Wire | undefined)[], feed: Feed): Reading {
  const { volts: v, amps: i } = feed
  const volts = number(v, 2) + ' V'
  switch (p.kind) {
    case 'plate':
    case 'beam':
    case 'block':
      return result([], false, 'Mounted')
    case 'battery':
      return result(
        [v, i],
        p.on && v > 0,
        p.on ? volts + ' · ' + number(i, 2) + ' A' : 'Off',
        feed.limited ? 'Overload' : undefined,
      )
    case 'resistor':
      return result([v, i * 1000], Math.abs(i) > 1e-7, number(i * 1000) + ' mA')
    case 'capacitor':
      return result([v, v], v > 0.05, volts)
    case 'voltmeter':
      return result([v], v > 0.01, volts)
    case 'relay': {
      const closed = high(read(p, 1))
      return result([v, +closed], closed, closed ? 'Closed' : 'Open')
    }
    case 'driver':
      return result([v], v > 0.01, volts)
    case 'led':
      return result(
        [saturate(i / 0.02)],
        i > 0.0001,
        number(i * 1000) + ' mA',
        i > 0.025 ? 'Add resistance' : undefined,
      )
    case 'lamp': {
      const light = saturate(((v / p.value) * saturate(read(p, 1, 1))) ** 2)
      return result(
        [light],
        light >= 0.005,
        Math.round(100 * light) + '%',
        v > p.value * 1.2 && light > 0 ? 'Voltage high' : undefined,
      )
    }
    case 'siren': {
      const alarm = v >= 3 && high(read(p, 1))
      return result([+alarm], alarm, alarm ? p.value + ' Hz' : 'Quiet')
    }
    case 'cooler': {
      const flow = ((saturate(v / 12) * p.value) / 100) * saturate(read(p, 1, 1))
      return result([flow, flow * 3000], flow > 0, Math.round(flow * 3000) + ' rpm')
    }
    case 'display': {
      const fields = links[3] ? 3 : links[2] ? 2 : 1
      const text =
        fields === 1
          ? read(p, 1).toFixed(p.value)
          : Array.from({ length: fields }, (_, i) =>
              Math.floor(read(p, i + 1))
                .toString()
                .padStart(2, '0'),
            ).join(':')
      return result([], v >= 3, v >= 3 ? text : 'Off')
    }
    default:
      return result([], false, 'Offline')
  }
}

const round = (v: number) => (Number.isFinite(v) ? Math.round(v * 10000) / 10000 : 0)
function snapshot(r: Reading): Reading {
  const out = { ...r, out: r.out.map(round) }
  if (r.scene) {
    const scene = { ...r.scene }
    for (const key of Object.keys(scene) as (keyof Scene)[]) scene[key] = round(scene[key])
    out.scene = scene
  }
  return out
}

export class Engine {
  private memory = new Map<number, Memory>()

  step(board: Board, dt: number): Readings {
    // A clock may run at 10 Hz. Always sample at least three times per
    // period, including single-step and batched headless simulation.
    const span = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 60)) : 0
    const ticks = Math.max(1, Math.ceil(span * 30))
    const nodes = new Map<number, Node>()
    const power: Part[] = []
    const cables: Wire[] = []
    for (const source of board.parts) {
      if (!Object.hasOwn(catalog, source.kind)) continue
      const spec = catalog[source.kind]
      const p = { ...source }
      if (spec.knob) {
        const [, min, max, step] = spec.knob
        const value = Number.isFinite(p.value) ? Math.max(min, Math.min(max, p.value)) : initial[p.kind]
        p.value = round(min + step * Math.round((value - min) / step))
      }
      if (spec.outputs[0] === 'Power' || spec.inputs[0] === 'Power') power.push(p)
      const prior = this.memory.get(p.id)
      const m: Memory =
        prior?.kind === p.kind
          ? { ...prior }
          : { kind: p.kind, elapsed: 0, edge: false, count: 0, trip: false }
      nodes.set(p.id, { p, m, links: [] })
    }
    for (const w of board.wires) {
      const a = nodes.get(w.from),
        b = nodes.get(w.to)
      if (!a || !b || b.links[w.input] || !Number.isInteger(w.input) || !Number.isInteger(w.out)) continue
      const out = catalog[a.p.kind].outputs[w.out],
        input = catalog[b.p.kind].inputs[w.input]
      if (!input || !out || portType(input) !== portType(out)) continue
      b.links[w.input] = w
      if (input === 'Power') cables.push(w)
    }
    let frame: Readings = {}
    for (let i = 0; i < ticks; i++) frame = this.solve(nodes, power, cables, span / ticks)
    const output: Readings = {}
    for (const n of nodes.values()) output[n.p.id] = snapshot(frame[n.p.id])
    if (span > 0) this.memory = new Map(Array.from(nodes, ([id, n]) => [id, n.m]))
    return output
  }

  private solve(nodes: Map<number, Node>, power: Part[], cables: Wire[], dt: number) {
    const frame: Readings = {}
    const visiting = new Set<number>()
    let grid: Map<number, Feed> | undefined
    const read: Sample = (p, i, fallback = 0) => {
      const link = nodes.get(p.id)?.links[i]
      if (!link) return fallback
      const node = nodes.get(link.from)!
      return (compute(node) ?? node.m.prior)?.out[link.out] ?? 0
    }
    const compute = ({ p, m, links }: Node): Reading | undefined => {
      if (frame[p.id]) return frame[p.id]
      if (visiting.has(p.id)) return m.prior
      visiting.add(p.id)
      let reading = logic(p, read, m, dt)
      if (grid && !reading) {
        const feed = grid.get(p.id) ?? dark
        reading =
          motion(p, read, feed, m.prior, dt, m.trip) ??
          video(p, read, nodes, feed.volts >= 3) ??
          instrument(p, read, links, feed)
        if (!links[0] && catalog[p.kind].inputs[0] === 'Power' && !reading.active)
          reading.warn = 'Connect power'
        else if (!links[0] && catalog[p.kind].inputs[0] === 'Shaft') reading.warn = 'Connect motor'
        else if (
          links[0] &&
          feed.volts > 0 &&
          feed.volts < 3 &&
          ['siren', 'display', 'camera', 'monitor', 'router'].includes(p.kind)
        )
          reading.warn = 'Needs 3 V'
      }
      visiting.delete(p.id)
      if (reading) frame[p.id] = reading
      return reading
    }
    // Controls take one sample of each sensor. Process an entire acyclic
    // signal path in one scan. Physical feedback uses the previous scan.
    for (const n of nodes.values()) compute(n)
    const source = (p: Part) => {
      if (p.kind === 'battery') return p.on ? p.value : 0
      const m = nodes.get(p.id)!.m
      const heat = m.prior?.scene?.heat ?? ambient
      if (heat >= 100) m.trip = true
      if (heat <= 55) m.trip = false
      return high(read(p, 0)) && !m.trip ? 48 : 0
    }
    grid = distribute(power, cables, read, source, (p) => nodes.get(p.id)?.m.prior?.out[0] ?? 0, dt)
    for (const n of nodes.values()) compute(n)
    for (const n of nodes.values()) n.m.prior = frame[n.p.id]
    return frame
  }
}
