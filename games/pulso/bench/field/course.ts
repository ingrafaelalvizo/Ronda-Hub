import type { Machine } from './machines'

export type Point = { x: number; y: number; z: number }
export type Wall = Point & { w: number; d: number; h: number; type: 'fence' | 'hurdle' | 'cargo' }
export const at = (x: number, z: number, y = 0): Point => ({ x, y, z })
function block(x: number, z: number, w: number, d: number, h = 2.1, type: Wall['type'] = 'fence'): Wall {
  return { ...at(x, z), w, d, h, type }
}
export const terrain = (kind: Machine, x: number, z: number) =>
  kind === 'rover'
    ? 1.6 * Math.sin(z * 0.18) * Math.cos(x * 0.22) +
      0.23 * Math.sin(z * 0.86 + x * 0.35) +
      0.95 * Math.sin(x * 0.14 + z * 0.12)
    : kind === 'sub'
      ? -17
      : 0
export const aerial = (k: Machine) => k === 'drone' || k === 'flyer' || k === 'sub'
export const fixed = (k: Machine) => k === 'arm' || k === 'factory'
export const tasks: Record<Machine, string> = {
  car: 'Brake at the finish after passing all five gates.',
  robot: 'Collect four cells and return to the charging pad.',
  rover: 'Scan five beacons across the dunes and park.',
  suit: 'Jump the rails, push two loads clear and stop on the pad.',
  drone: 'Fly through four rings and land on the pad.',
  flyer: 'Race through six sky rings and land on the pad.',
  sub: 'Collect four samples and surface by the buoy.',
  rocket: 'Rise above 30 m. Return to the pad below 3 m/s.',
  arm: 'Pick up each crate and load the matching bin.',
  factory: 'Route eight parcels. Increase speed for a faster run.',
}
export const controls: Record<Machine, string> = {
  car: 'W S drive  ·  A D steer  ·  Space brake',
  robot: 'W S drive  ·  A D pivot  ·  Space brake',
  rover: 'W S drive  ·  A D steer  ·  Space brake',
  suit: 'W S move  ·  A D turn  ·  Space jump  ·  W push',
  drone: 'W S fly  ·  A D turn  ·  E up  ·  Q down  ·  Space brake',
  flyer: 'W S fly  ·  A D turn  ·  E up  ·  Q down  ·  Space brake',
  sub: 'W S swim  ·  A D turn  ·  E rise  ·  Q dive  ·  Space brake',
  rocket: 'W thrust  ·  S cut  ·  A D trim  ·  Space stabilize',
  arm: 'A D rotate  ·  W S reach  ·  Space pick up / drop',
  factory: 'A D select lane  ·  W S belt speed  ·  Space hold',
}
const route: Record<Machine, Point[]> = {
  car: [at(0, 19), at(12, 47), at(-7, 73), at(-19, 103), at(3, 130), at(3, 155)],
  robot: [at(0, 10), at(15, 24), at(-14, 36), at(-15, 14), at(0, 0)],
  rover: [at(0, 14), at(-16, 29), at(10, 42), at(20, 61), at(-6, 78), at(-11, 91)],
  suit: [at(0, 15), at(0, 27), at(0, 40), at(0, 53), at(0, 66)],
  drone: [at(0, 14, 5), at(8, 29, 10), at(-6, 46, 6), at(-10, 61, 11), at(0, 79)],
  flyer: [
    at(0, 24, 7),
    at(-12, 53, 16),
    at(-12, 88, 9),
    at(12, 121, 14),
    at(14, 152, 21),
    at(0, 185, 12),
    at(0, 214),
  ],
  sub: [at(0, 15, -5), at(7, 35, -11), at(-9, 54, -8), at(-9, 75, -13), at(0, 96)],
  rocket: [at(0, 0, 30), at(0, 0)],
  arm: [at(0, 6), at(4.5, 4), at(-3, 6.5), at(0, 4)],
  factory: [],
}
export const waypoints = (k: Machine) => route[k]
export const obstacles: Partial<Record<Machine, Wall[]>> = {
  car: [
    block(-8, 33, 18, 2),
    block(13, 62, 15, 2),
    block(0, 87, 15, 2),
    block(-18, 119, 16, 2),
    block(-7, 144, 8, 2),
  ],
  robot: [
    block(-20, 17, 1, 45),
    block(20, 17, 1, 45),
    block(0, -5, 40, 1),
    block(0, 40, 40, 1),
    block(-9, 21, 1.5, 26),
    block(0, 16, 18, 1.5),
    block(9, 30, 21, 1.5),
    block(-17, 8, 4, 1.5),
  ],
  suit: [
    block(-6, 33, 1, 69),
    block(6, 33, 1, 69),
    block(0, 10, 11, 0.6, 0.98, 'hurdle'),
    block(0, 22, 11, 1, 1.85, 'cargo'),
    block(0, 35, 11, 0.6, 0.98, 'hurdle'),
    block(0, 48, 11, 1, 1.85, 'cargo'),
  ],
  flyer: [block(6, 70, 8, 8, 15), block(-3, 115, 7, 10, 9), block(19, 179, 10, 10, 22)],
  drone: [block(-6, 24, 5, 6, 11), block(8, 51, 6, 6, 9)],
  sub: [block(11, 18, 8, 8, 12), block(-12, 35, 6, 6, 13), block(5, 60, 8, 8, 14)],
}
export const bins = [at(-6, -1), at(6, -1)]
export const colors = [0x28cde5, 0xff6b37]
export const line = [0, 2, 1, 2, 0, 1, 0, 2, 2, 1, 0, 1]
export const laneNames = ['LEFT', 'CENTER', 'RIGHT']
export const palette = [colors[0], 0xf6c442, colors[1]]
export const armTarget = (step: number, holding: boolean) => (holding ? bins[step % 2] : route.arm[step])
export const armTip = (turn: number, reach: number) => at(Math.sin(turn) * reach, Math.cos(turn) * reach)
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export function ringSize(k: Machine) {
  return k === 'flyer' ? 4.3 : k === 'drone' || k === 'sub' ? 3 : 4
}
export function total(k: Machine) {
  return k === 'factory' ? 8 : route[k].length
}
export function bounds(k: Machine) {
  const half = k === 'robot' ? 20 : k === 'suit' ? 6 : k === 'rocket' ? 12 : 36
  return { half, start: -10, end: Math.max(20, ...route[k].map((p) => p.z)) + 13 }
}
