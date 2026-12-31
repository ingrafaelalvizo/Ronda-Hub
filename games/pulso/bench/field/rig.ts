import { catalog, Engine, type Board, type Part, type Wire } from '../engine'
import { footprint, pose } from '../fittings'
import { isMachine, type Machine } from './machines'

export type Module = { part: Part; x: number; y: number; z: number; turn: number; kg: number }
export type Rig = {
  kind: Machine
  body: Part
  modules: Module[]
  wires: Wire[]
  power: number
  cooling: number
  capacity: number
  mass: number
  cx: number
  cy: number
  cz: number
  radius: number
  armor: number
  detachable?: number
}
const weight: Record<string, number> = {
  battery: 5,
  motor: 3,
  plate: 6,
  core: 13,
  cooler: 1,
  beam: 2,
  block: 1,
}

// Freeze a single specimen. Other makers can carry on editing the shared
// bench, and crashes never remove components from the saved design.
export function prepare(source: Board, id: number): Rig | string {
  const board = structuredClone(source)
  const lookup = new Map(board.parts.map((p) => [p.id, p]))
  const body = lookup.get(id)
  if (!body || !isMachine(body.kind)) return 'Select a machine to take to the proving ground.'
  const kind = body.kind
  const input = (p: Part, n = 0) => {
    const wire = board.wires.find((w) => w.to === p.id && w.input === n)
    return wire && lookup.get(wire.from)
  }
  const direct = kind === 'suit' || kind === 'flyer'
  const motor = direct ? body : input(body)
  if (!motor || (!direct && motor.kind !== 'motor'))
    return 'Wire Motor · Shaft to ' + catalog[kind].label + ' · Shaft.'
  const throttle = input(motor, 1)
  if (!throttle) return direct ? 'Connect a dial to Lift.' : 'Connect a dial to Motor · Throttle.'
  // A dial set to zero is handed over to the pedals. Nonzero settings
  // become a governor. Custom controls still run through the bench solver.
  if (throttle.kind === 'dial' && !throttle.value) throttle.value = 100
  let supply = input(motor)
  for (let i = 0; supply && i < board.parts.length && !['core', 'battery'].includes(supply.kind); i++)
    supply = input(supply)
  if (supply?.kind === 'core') {
    const ignition = input(supply)
    if (ignition?.kind === 'switch') ignition.on = true
  }
  const r = new Engine().step(board, 1)
  const available = (r[body.id].scene?.energy ?? 0) / 100
  const power = direct
    ? (kind === 'flyer' ? 62000 * available : 5500 * available ** 2) *
      (kind === 'suit' ? Math.max(0, Math.min(1, r[throttle.id].out[0])) : 1)
    : Math.abs(r[motor.id].out[0])
  if (power < 1) return 'No drive power. Check the supply, ignition and throttle.'
  const brake = input(body, direct ? 3 : 1)
  if (brake && r[brake.id].out[0] >= 0.5) return 'Release the brake before testing.'

  const modules: Module[] = []
  const boxes: { x: number; z: number; w: number; d: number; parent: number }[] = []
  let overlap = false
  function mount(parent: Module) {
    for (const part of board.parts) {
      if (part.mount?.parent !== parent.part.id) continue
      let { x, z, turn } = pose(part)
      let [w, d] = footprint(part.kind)
      if (turn % 2) [w, d] = [d, w]
      if (
        boxes.some(
          (b) =>
            b.parent === parent.part.id &&
            Math.abs(b.x - x) < (b.w + w) / 2 - 0.04 &&
            Math.abs(b.z - z) < (b.d + d) / 2 - 0.04,
        )
      )
        overlap = true
      boxes.push({ x, z, w, d, parent: parent.part.id })
      for (let i = 0; i < parent.turn; i++) [x, z] = [z, -x]
      const m = {
        part,
        x: x + parent.x,
        z: z + parent.z,
        turn: (turn + parent.turn) % 4,
        y: parent.y + footprint(parent.part.kind)[2],
        kg: isMachine(part.kind) ? part.value : (weight[part.kind] ?? 0.5),
      }
      modules.push(m)
      mount(m)
    }
  }
  mount({ part: body, x: 0, y: 0, z: 0, turn: 0, kg: body.value })
  if (overlap) return 'Overlapping parts on a deck. Move them apart or stack them on supports.'
  let mass = body.value,
    cx = 0,
    cy = mass * (kind === 'suit' ? 2.4 : 0.6),
    cz = 0,
    armor = 1,
    radius = kind === 'suit' ? 0.67 : 1.18
  let cooling = supply?.kind === 'core' ? (r[input(supply, 1)?.id ?? -1]?.out[0] ?? 0) : 0
  let detachable: number | undefined,
    leverage = 0
  for (const m of modules) {
    mass += m.kg
    cx += m.x * m.kg
    cy += (m.y + footprint(m.part.kind)[2] / 2) * m.kg
    cz += m.z * m.kg
    radius = Math.max(radius, 0.34 * (Math.abs(m.z) + footprint(m.part.kind)[m.turn % 2 ? 0 : 1] / 2))
    const part = m.part
    if (part.kind === 'beam') armor += 0.12
    if (part.kind === 'cooler') cooling = Math.max(cooling, r[part.id]?.out[0] ?? 0)
    const moment = Math.hypot(m.x, m.z, m.y)
    if (
      moment > leverage &&
      ![motor.id, supply?.id, throttle.id].includes(part.id) &&
      !board.wires.some((w) => w.from === part.id) &&
      !modules.some((n) => n.part.mount?.parent === part.id)
    ) {
      detachable = part.id
      leverage = moment
    }
  }
  // Bench studs to metres. Capacity is the energy budget of the test pack
  // (joules), scaled by supply voltage, not an infinite power source.
  const capacity = supply?.kind === 'core' ? supply.value * 80_000 : (165_000 * (supply?.value ?? 48)) / 48
  const mounted = new Set([body.id, ...modules.map((m) => m.part.id)])
  const wires = board.wires.filter((w) => mounted.has(w.from) && mounted.has(w.to))
  const rig: Rig = {
    kind,
    modules,
    body,
    wires,
    power,
    cooling: Math.min(1, cooling),
    capacity,
    mass,
    cx: (0.34 * cx) / mass,
    cy: (0.34 * cy) / mass,
    cz: (0.34 * cz) / mass,
    armor: Math.min(2, armor),
    radius,
    detachable,
  }
  if ((kind === 'drone' || kind === 'flyer') && lift(rig) < 9.95 * mass)
    return 'Too heavy to lift. Raise power or reduce payload.'
  if (kind === 'rocket' && lift(rig) < 12 * mass) return 'Too heavy to launch. Raise power or reduce payload.'
  if (kind === 'suit' && jumpSpeed(rig) < 5) return 'Too heavy to jump. Raise lift or reduce payload.'
  if (kind === 'sub' && Math.abs(mass - 160) > 45)
    return 'Adjust ballast. Total mass ' + mass + ' kg · aim for 160 kg.'
  return rig
}
export function lift(r: Rig) {
  if (r.kind === 'rocket') return r.power * 0.52
  // Same ideal rotor approximation as the bench, with a different disk area.
  const area = r.kind === 'drone' ? 5 : 20
  return (r.power * 0.8 * Math.sqrt(2 * 1.2 * area)) ** (2 / 3)
}
export function jumpSpeed(r: Rig) {
  return Math.sqrt(Math.max(0, 2 * (r.power / r.mass - 9.81) * 1.25))
}
