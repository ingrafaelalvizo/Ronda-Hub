import { clamp } from '../common/net'
export const ports = {
  lagoon: { name: 'Coral Bay', code: 'CRL', tag: 'Tropical islands', factor: 1 },
  alpine: { name: 'Sierra Fjord', code: 'SIE', tag: 'Snow peaks', factor: 1.22 },
  harbor: { name: 'Port Luma', code: 'LUM', tag: 'Harbor skyline', factor: 1.1 },
}
export type Destination = keyof typeof ports
export function destination(key: unknown): Destination {
  return key === 'alpine' || key === 'harbor' ? key : 'lagoon'
}
export const alternate = { name: 'Faro', code: 'FAR', tag: 'Alternate runway' }
export const latitude = (n: number) => clamp(n, 0, 1)
// Cell boundaries are shared by the simulation and dispatch map.
export function cells(length: number) {
  return length > 60000
    ? [
        [0.14, 0.23],
        [0.39, 0.51],
        [0.72, 0.84],
      ]
    : [
        [0.2, 0.38],
        [0.64, 0.79],
      ]
}
export function forecast(weather: string, progress: number, length: number) {
  let rain = 0,
    cloud = weather === 'cloud' ? 0.73 : weather === 'storm' ? 0.58 : weather === 'wind' ? 0.35 : 0.09
  if (weather === 'storm') {
    for (const [start, end] of cells(length)) {
      const strength = latitude(Math.min(progress - start, end - progress) / 0.033)
      rain = Math.max(rain, strength)
    }
    cloud += 0.41 * rain
  } else if (weather === 'cloud') cloud += 0.15 * Math.sin(progress * 14)
  return { rain, cloud }
}
export function lighting(hour: unknown, progress: number) {
  const t = latitude(progress)
  // Accelerated time during dusk crossings. Night flights start under the moon and arrive at dawn.
  const night =
    hour === 'dusk' ? latitude((t - 0.29) * 1.8) : hour === 'night' ? 1 - latitude((t - 0.69) * 3.2) : 0
  return { night, sunset: hour === 'day' ? 0 : 1 - Math.abs(2 * night - 1) }
}
