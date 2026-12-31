import type { Part, Wire } from './engine'

export type Sample = (part: Part, input: number, fallback?: number) => number
export const saturate = (x: number) => Math.min(1, Math.max(0, x))
export type Feed = { volts: number; amps: number; watts: number; limited: boolean }
export const dark: Feed = { volts: 0, amps: 0, watts: 0, limited: false }

// One DC supply per branch, with a common return. A driver's voltage ratio
// scales its reflected current too, so it can't create energy downstream.
function conductance(p: Part, read: Sample, lit: boolean) {
  switch (p.kind) {
    case 'voltmeter':
      return 1 / 1e6
    case 'led':
      return lit ? 1 / 10 : 0
    case 'lamp':
      return (4 * saturate(read(p, 1, 1)) ** 2) / p.value ** 2
    case 'siren':
      return read(p, 1) >= 0.5 ? 2 / 144 : 0
    case 'display':
      return 0.25 / 144
    case 'monitor':
      return 6 / 144
    case 'camera':
      return read(p, 2, 1) >= 0.5 ? 3 / 144 : 0
    case 'router':
      return 2 / 144
    case 'cooler':
      return (6 / 144) * ((p.value / 100) * saturate(read(p, 1, 1))) ** 2
    case 'motor':
      return (p.value / 48 ** 2) * saturate(read(p, 1)) ** 2
    case 'suit':
      return (40 + 5500 * saturate(read(p, 1))) / 48 ** 2
    case 'flyer':
      return (62000 / 48 ** 2) * saturate(read(p, 1)) ** 2
    default:
      return 0
  }
}

type Branch = {
  p: Part
  kids: Branch[]
  ratio: number
  resistance: number
  g: number
  offset: number
  lit: boolean
  supply: boolean
}

// Replace each subtree with I = gV - offset. A backward Euler capacitor
// contributes C/dt and a current source based on its previous charge. This
// stays stable even when the RC time constant is shorter than one game tick.
export function distribute(
  parts: Part[],
  wires: Wire[],
  read: Sample,
  source: (p: Part) => number,
  prior: (p: Part) => number,
  dt: number,
) {
  const branches = new Map<number, Branch>()
  const result = new Map<number, Feed>()
  const roots = new Set<number>()
  for (const p of parts) {
    const supply = p.kind === 'battery' || p.kind === 'core'
    const ratio =
      p.kind === 'relay'
        ? Number(read(p, 1) >= 0.5)
        : p.kind === 'driver'
          ? (saturate(read(p, 1)) * p.value) / 100
          : 1
    const resistance = p.kind === 'resistor' ? p.value : p.kind === 'capacitor' ? 0.1 : 0
    branches.set(p.id, { p, kids: [], supply, ratio, resistance, g: 0, offset: 0, lit: false })
    roots.add(p.id)
  }
  for (const w of wires) {
    const src = branches.get(w.from),
      sink = branches.get(w.to)
    if (!src || !sink || sink.supply) continue
    src.kids.push(sink)
    roots.delete(w.to)
  }

  function reduce(n: Branch) {
    n.g = conductance(n.p, read, n.lit)
    n.offset = n.p.kind === 'led' && n.lit ? 2 * n.g : 0
    if (n.p.kind === 'capacitor') {
      const g = (n.p.value * 1e-6) / Math.max(dt, 1e-7)
      n.g += g
      n.offset += g * prior(n.p)
    }
    for (const child of n.kids) {
      reduce(child)
      const factor = child.ratio / (1 + child.resistance * child.g)
      n.g += factor * child.ratio * child.g
      n.offset += factor * child.offset
    }
  }
  let changed = false
  function pass(n: Branch, input: number, floating = false) {
    const { g, offset, p, ratio, resistance } = n
    const maxAmps = p.kind === 'battery' ? 50 : p.kind === 'core' ? (p.value * 1000) / 48 : Infinity
    const limited = g * input - offset > maxAmps + 1e-8
    // An open relay isolates its load so stored charge can still power it.
    const v = limited
      ? (maxAmps + offset) / g
      : floating || !ratio
        ? g > 0
          ? offset / g
          : 0
        : (input * ratio + resistance * offset) / (1 + resistance * g)
    const i = g * v - offset
    result.set(p.id, { volts: v, amps: i, watts: v * i, limited })
    if (p.kind === 'led' && n.lit !== v > 2 + 1e-9) {
      changed = true
      n.lit = !n.lit
    }
    for (const child of n.kids) pass(child, v)
  }
  for (const id of roots) {
    const root = branches.get(id)!
    // LEDs are piecewise linear. Re-evaluate the branch when any diode
    // crosses its forward drop. The pass limit bounds work on large builds.
    for (let i = 0; i < 5; i++) {
      changed = false
      reduce(root)
      pass(root, root.supply ? source(root.p) : 0, !root.supply)
      if (!changed) break
    }
  }
  return result
}
