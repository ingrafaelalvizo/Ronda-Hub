// What floats around each planet. Built from a seed, so the server and every browser agree without sending it.
import { rng } from '../common/net'
import { planets, stations, planetIds, type PlanetId, type V3 } from './data'

export type Rock = { x: number; y: number; z: number; r: number; spin: number; kind: number }
export type Signal = {
  id: string
  name: string
  at: V3
  model: 'derelict' | 'probe' | 'drifter' | 'monolith' | 'pod' | 'bones' | 'buoy'
  text: string
  pay: number
}
export type Sector = { id: PlanetId; rocks: Rock[]; signals: Signal[]; ring?: V3 }

const found: Record<PlanetId, Omit<Signal, 'id'>[]> = {
  solace: [
    {
      name: 'Weather buoy 7',
      at: [-2600, 500, 1800],
      model: 'buoy',
      text: 'Forecast for Solace: sun, light wind, and one (1) invasion fleet. Somebody typed "just kidding" under it, four years ago.',
      pay: 60,
    },
    {
      name: 'Old torchship',
      at: [5200, -900, 2600],
      model: 'derelict',
      text: 'The log ends mid sentence: "We turned the lights off so it would stop looking in. It has not st"',
      pay: 180,
    },
  ],
  kharat: [
    {
      name: 'Cargo pod',
      at: [3100, 400, 1500],
      model: 'pod',
      text: 'Two thousand left boots. The order form says: RUSH.',
      pay: 90,
    },
    {
      name: 'The long bones',
      at: [-5600, 900, 3400],
      model: 'bones',
      text: 'A skeleton eleven hundred metres long, curled around nothing. Your radio plays a heartbeat until you leave.',
      pay: 220,
    },
  ],
  veyra: [
    {
      name: 'Lost probe',
      at: [2400, 1100, -1600],
      model: 'probe',
      text: 'It has been singing the same four notes for 900 years. It stops when you answer, then starts again, happier.',
      pay: 120,
    },
    {
      name: 'Drifter',
      at: [-4300, -700, -2500],
      model: 'drifter',
      text: 'An empty spacesuit, waving. The glove is tied to a spring. Someone on your crew laughs. Someone does not.',
      pay: 110,
    },
  ],
  nerith: [
    {
      name: 'Courier wreck',
      at: [-3900, 300, 2900],
      model: 'derelict',
      text: 'Undelivered mail. A birthday card reads: "See you soon, little wave." You could bring it to Tidewatch.',
      pay: 160,
    },
    {
      name: 'Buoy choir',
      at: [3600, -500, 2200],
      model: 'buoy',
      text: 'Forty buoys hum in harmony whenever a whale passes beneath the clouds. They are all humming now.',
      pay: 90,
    },
  ],
  morrow: [
    {
      name: 'Black slab',
      at: [-4700, 1400, 1200],
      model: 'monolith',
      text: 'Perfectly smooth, one to four to nine. Your reflection arrives half a second late.',
      pay: 260,
    },
    {
      name: 'Escape pod',
      at: [4100, -600, 3100],
      model: 'pod',
      text: 'Occupied by a cook droid that refuses to leave until you rate the soup. You give it five stars.',
      pay: 120,
    },
  ],
  hyoth: [
    {
      name: 'Frozen sentinel',
      at: [-3300, -400, -3000],
      model: 'drifter',
      text: 'A guard from a war nobody remembers, still at attention. The ice around the boots is warm.',
      pay: 170,
    },
    {
      name: 'Deep signal',
      at: [5400, 800, -900],
      model: 'probe',
      text: 'It transmits coordinates. They are yours. They update as you read them.',
      pay: 240,
    },
  ],
}
const cache = new Map<PlanetId, Sector>()
export function sector(id: PlanetId): Sector {
  let s = cache.get(id)
  if (s) return s
  const r = rng(planets[id].seed * 31),
    rocks: Rock[] = [],
    n = { solace: 2, kharat: 4, veyra: 3, nerith: 2, morrow: 5, hyoth: 4 }[id]
  for (let c = 0; c < n; c++) {
    // Keep fields clear of the gate, the station and the arrival point.
    let at: V3 = [0, 0, 0]
    for (let k = 0; k < 40; k++) {
      const a = r() * 6.283,
        d = 2600 + r() * 4200
      at = [Math.cos(a) * d, (r() - 0.5) * 2400, Math.sin(a) * d]
      const st = Object.values(stations).find((v) => v.planet === id)?.at
      if (Math.hypot(at[0], at[2] + 6400) > 2600 && (!st || Math.hypot(at[0] - st[0], at[2] - st[2]) > 2200))
        break
    }
    const long = 500 + r() * 700
    for (let i = 0; i < 46; i++) {
      const u = (r() + r() - 1) * long,
        big = r() ** 5
      rocks.push({
        x: at[0] + u,
        y: at[1] + (r() - 0.5) * 360,
        z: at[2] + (r() + r() - 1) * long * 0.7,
        r: 7 + r() * 22 + big * 130,
        spin: (r() - 0.5) * 0.12,
        kind: Math.floor(r() * 4),
      })
    }
  }
  s = { id, rocks, signals: found[id].map((f, i) => ({ ...f, id: id + ':' + i })) }
  cache.set(id, s)
  return s
}
export const allSignals = planetIds.flatMap((p) => sector(p).signals)
export const stationOf = (id: PlanetId) =>
  Object.entries(stations).find(([, s]) => s.planet === id)?.[0] as keyof typeof stations | undefined
// Push a sphere out of the rocks. Returns the impact depth.
export function bump(id: PlanetId, p: { x: number; y: number; z: number }, radius: number) {
  let hit = 0
  for (const k of sector(id).rocks) {
    const dx = p.x - k.x,
      dy = p.y - k.y,
      dz = p.z - k.z,
      reach = k.r * 0.92 + radius
    if (Math.abs(dx) > reach || Math.abs(dy) > reach || Math.abs(dz) > reach) continue
    const d = Math.hypot(dx, dy, dz) || 1
    if (d >= reach) continue
    const push = reach - d
    p.x += (dx / d) * push
    p.y += (dy / d) * push
    p.z += (dz / d) * push
    hit = Math.max(hit, push)
  }
  return hit
}
