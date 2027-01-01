import type { Zone } from './data'

// Each stop is a column of water. A crab on the seabed and a gull overhead
// can follow the same chart without having to reach an arbitrary depth.
export const stopRadius = 72
export const migrationRate = 0.0015 // fraction of adult growth per second
const circuits = {
  tropics: [
    { x: -830, z: 410, name: 'North shallows' },
    { x: -500, z: 580, name: 'Coral strait' },
    { x: -527, z: 830, name: 'Lagoon mouth' },
    { x: -770, z: 1085, name: 'Seagrass beds' },
    { x: -1150, z: 560, name: 'West reef' },
  ],
  antarctica: [
    { x: -980, z: -852, name: 'West pack ice' },
    { x: -455, z: -865, name: 'Seal coast' },
    { x: 123, z: -870, name: 'Ice channel' },
    { x: 760, z: -870, name: 'East shelf' },
    { x: 416, z: -690, name: 'Krill banks' },
    { x: -334, z: -690, name: 'Polar current' },
  ],
  open: [
    { x: -790, z: -240, name: 'Western trench' },
    { x: -124, z: -420, name: 'Cold current' },
    { x: 513, z: -330, name: 'Northern drop' },
    { x: 520, z: 250, name: 'Pelagic shelf' },
    { x: -60, z: 685, name: 'Reef passage' },
    { x: -318, z: 146, name: 'Deep basin' },
  ],
  jungle: [
    { x: 690, z: 745, name: 'Mangrove edge' },
    { x: 960, z: 530, name: 'River mouth' },
    { x: 1235, z: 760, name: 'Green coast' },
    { x: 985, z: 1130, name: 'South delta' },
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
  const zone = hatch === 'tropics' || hatch === 'antarctica' || hatch === 'jungle' ? hatch : 'open'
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
