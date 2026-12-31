// Score-space positions stay the same across screen sizes. The stage uses
// this viewBox directly and maps each pointer sample back into these units.
export type Point = { x: number; y: number }
export type Arc = { start: Point; control: Point; end: Point }
export const targetRadius = 43
export const followRadius = 74
export const orbitBox = '0 0 1000 460'

const route = [
  [100, 205],
  [235, 100],
  [414, 170],
  [595, 100],
  [802, 113],
  [901, 270],
  [740, 351],
  [560, 275],
  [390, 355],
  [201, 349],
]
// A long note travels one extra step. Alternate direction and mirror the
// phrase by instrument to keep each part distinct.
export function arcFor(slot: number, role: number, seed: number, pitch: number): Arc {
  // Vary height with pitch and let the phrase drift across the stage on each
  // repetition, keeping quick jumps short enough to play with one pointer.
  function anchor(i: number) {
    const index = role % 2 ? route.length - (i % route.length) : i
    const [column, row] = route[(index + seed) % route.length]
    const x = Math.max(108, Math.min(892, column + 21 * Math.sin(i * 0.4 + seed)))
    const y = Math.max(108, Math.min(352, row + (5.5 - (pitch % 12)) * 4))
    return { x, y: role < 3 ? y : 460 - y }
  }
  const start = anchor(slot)
  const end = anchor(slot + 1)
  const control = {
    x: (start.x + end.x) / 2,
    y: Math.max(80, Math.min(380, (start.y + end.y) / 2 + (start.y > 230 ? -112 : 112))),
  }
  return { start, end, control }
}

export function along(arc: Arc, fraction: number): Point {
  const t = Math.min(1, Math.max(0, fraction)),
    u = 1 - t
  const { start, control, end } = arc
  return {
    x: u * u * start.x + 2 * t * u * control.x + t * t * end.x,
    y: u * u * start.y + 2 * t * u * control.y + t * t * end.y,
  }
}

export function near(point: unknown, center: Point, radius: number): boolean {
  if (!point || typeof point !== 'object' || !('x' in point) || !('y' in point)) return false
  return (
    typeof point.x === 'number' &&
    typeof point.y === 'number' &&
    Math.hypot(point.x - center.x, point.y - center.y) <= radius
  )
}

// Count the middle of the slide in thirds. One dropped packet or a brief
// excursion is recoverable, but tapping just the two ends earns no hold.
export function follow(mask: number, arc: Arc, progress: number, point: unknown) {
  if (progress < 0.14 || progress >= 0.86 || !near(point, along(arc, progress), followRadius)) return mask
  return mask | (1 << Math.floor((progress - 0.14) / 0.24))
}
export const traced = (mask: number) => (mask & (mask - 1)) !== 0
