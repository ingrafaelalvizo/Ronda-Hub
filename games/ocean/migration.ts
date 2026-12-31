import type { Zone } from './data'

// Each stop is a column of water. A crab on the seabed and a gull overhead
// can follow the same chart without having to reach an arbitrary depth.
export const stopRadius = 72
export const migrationRate = 0.0015 // fraction of adult growth per second
const circuits = {
  tropics: [
    { x: -575, z: 284, name: 'North shallows' },
    { x: -354, z: 378, name: 'Coral strait' },
    { x: -365, z: 596, name: 'Lagoon mouth' },
    { x: -595, z: 645, name: 'Seagrass beds' },
    { x: -800, z: 463, name: 'West reef' },
  ],
  antarctica: [
    { x: -680, z: -590, name: 'West pack ice' },
    { x: -315, z: -655, name: 'Seal coast' },
    { x: 85, z: -608, name: 'Ice channel' },
    { x: 488, z: -635, name: 'East shelf' },
    { x: 288, z: -431, name: 'Krill banks' },
    { x: -231, z: -450, name: 'Polar current' },
  ],
  open: [
    { x: -545, z: -165, name: 'Western trench' },
    { x: -86, z: -346, name: 'Cold current' },
    { x: 355, z: -214, name: 'Northern drop' },
    { x: 381, z: 182, name: 'Pelagic shelf' },
    { x: 41, z: 474, name: 'Reef passage' },
    { x: -220, z: 101, name: 'Deep basin' },
  ],
}
export const migrationZones = Object.values(circuits).flat()
export const migrationAt = ({ x, z }: { x: number; z: number }) =>
  migrationZones.find((stop) => (x - stop.x) ** 2 + (z - stop.z) ** 2 <= stopRadius ** 2)
export type Migration = { zone: keyof typeof circuits; start: number; visited: number; stops: number[] }
// Ordered visits award the circuit bonuses. Every distinct home stop counts for Prime.
export function recordStop(m: Migration, stop: NonNullable<ReturnType<typeof migrationAt>>) {
  const path = circuits[m.zone]
  const i = path.indexOf(stop)
  if (i < 0) return
  const order = (i - m.start + path.length) % path.length
  if (!m.stops.includes(order)) m.stops.push(order)
}
export const circuitComplete = (m: Migration) => m.stops.length === circuits[m.zone].length
export function beginMigration(hatch: Zone, from: { x: number; z: number }): Migration {
  const zone = hatch === 'tropics' || hatch === 'antarctica' ? hatch : 'open'
  let start = 0,
    closest = Infinity
  circuits[zone].forEach(({ x, z }, i) => {
    const distance = Math.hypot(from.x - x, from.z - z)
    if (distance < closest) {
      start = i
      closest = distance
    }
  })
  if (closest <= stopRadius) start = (start + 1) % circuits[zone].length
  return { zone, start, visited: 0, stops: [] }
}

export function route(m: Migration) {
  const path = circuits[m.zone]
  return path.slice(m.start).concat(path.slice(0, m.start))
}
export function destination(m: Migration) {
  const path = circuits[m.zone]
  return path[(m.start + m.visited) % path.length]
}
export const bonus = (m: Migration) => ((m.visited + 1) % circuits[m.zone].length ? 4 : 8)
