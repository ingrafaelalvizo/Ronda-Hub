// Which part of a planet a place belongs to: towns, battle fronts, ruins, woods, gorges, lava and water.
// Pure data on a coarse grid. It paints the ground, places war props and picks the mood of the screen.
import { rng } from '../common/net'
import { planets, type PlanetId } from './data'
import { ground, half, type FloraId, type Ground } from './ground'
import { smooth } from './ground-noise'

export const zoneStep = 16,
  zoneSide = (half * 2) / zoneStep + 1
export type Area = 'wild' | 'town' | 'front' | 'ruin' | 'forest' | 'cave' | 'lava' | 'water' | 'night'
export type Front = { x: number; z: number; r: number; yaw: number; wreck: boolean } // yaw looks at the defenders
export type Zones = {
  fronts: Front[]
  area: Uint8Array // index in `areas`
  // Per cell: battle damage, shade of leaves, standing water or wet soil, soot of a burnt town.
  soil: Uint8Array
}
export const areas: Area[] = ['wild', 'town', 'front', 'ruin', 'forest', 'cave', 'lava', 'water', 'night']
const wooded: Partial<Record<FloraId, number>> = {
  oak: 1,
  poplar: 0.7,
  giant: 3,
  mid: 0.8,
  pine: 0.9,
  palm: 0.5,
}
const [, town, front, ruin, forest, cave, lava, water, gloom] = areas.map((_, i) => i)
// Places far from every lamp.
const dark: Partial<Record<PlanetId, string[]>> = { veyra: ['den', 'glowfen'], hyoth: ['white', 'choir'] }
const made = new Map<PlanetId, Zones>()

// Math.hypot is ten times slower.
const dist = (a: number, b: number) => Math.sqrt(a * a + b * b)
// One battlefield outside every town, on open ground beside the road, and one around every fallen capital ship.
function findFronts(g: Ground): Front[] {
  const out: Front[] = [],
    r = rng(planets[g.id].seed + 411),
    places = [...g.towns, ...g.sites]
  for (const t of g.towns) {
    let best: Front | undefined,
      least = 1e9
    for (let i = 0; i < 48; i++) {
      const a = (i / 16) * Math.PI * 2 + r() * 0.2,
        d = t.r + 75 + (i % 3) * 34,
        x = t.x + Math.sin(a) * d,
        z = t.z + Math.cos(a) * d,
        y = g.height(x, z)
      if (Math.abs(x) > 1000 || Math.abs(z) > 1000) continue
      let cost = Math.max(0, 190 - dist(x - g.pad.x, z - g.pad.z)) * 0.5,
        road = 0
      for (const p of places) if (p !== t) cost += Math.max(0, p.r + 74 - dist(x - p.x, z - p.z)) * 0.6
      for (let k = 0; k < 24; k++) {
        const b = k * 2.4,
          s = 66 * Math.sqrt((k + 0.5) / 24),
          h = g.height(x + Math.cos(b) * s, z + Math.sin(b) * s)
        cost += Math.abs(h - y) * 0.35 + (g.water !== null && h < g.water + 0.5 ? 9 : 0)
        road = Math.max(road, g.roads[g.index(x + Math.cos(b) * s, z + Math.sin(b) * s)])
      }
      cost -= road * 0.12
      if (cost < least) {
        least = cost
        best = { x, z, r: 68, yaw: Math.atan2(x - t.x, z - t.z), wreck: false }
      }
    }
    if (best && least < 90) out.push(best)
  }
  for (const s of g.sites)
    if (s.kind === 'wreck') out.push({ x: s.x, z: s.z, r: s.r + 12, yaw: 0, wreck: true })
    else if (s.kind === 'camp' && g.id === 'nerith')
      out.push({ x: s.x, z: s.z, r: s.r + 20, yaw: 0, wreck: false })
  return out
}
export function zones(g: Ground): Zones {
  let out = made.get(g.id)
  if (out) return out
  const n = zoneSide,
    fronts = findFronts(g),
    area = new Uint8Array(n * n),
    soil = new Uint8Array(n * n * 4),
    trees = new Float32Array(n * n),
    wet = g.water ?? -9999
  for (const p of g.plants) {
    const w = wooded[p.kind]
    if (w) trees[Math.round((p.z + half) / zoneStep) * n + Math.round((p.x + half) / zoneStep)] += w * p.s
  }
  const heights = new Float32Array(n * n),
    row = new Float32Array(n * n),
    leaves = new Float32Array(n * n),
    enough = g.id === 'veyra' ? 4.5 : 6
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k++) {
      heights[k] = g.height(i * zoneStep - half, j * zoneStep - half)
      // Spread the crowns over two cells in each direction.
      if (i > 1 && i < n - 2)
        row[k] = trees[k] + trees[k - 1] + trees[k + 1] + 0.6 * (trees[k - 2] + trees[k + 2])
    }
  for (let k = n * 2; k < n * (n - 2); k++)
    leaves[k] = row[k] + row[k - n] + row[k + n] + 0.6 * (row[k - n * 2] + row[k + n * 2])
  // High ground on two opposite sides makes a gorge.
  const wall = (k: number, o: number) => Math.min(heights[k + o], heights[k - o])
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k++) {
      const h = heights[k]
      let what = leaves[k] > enough ? forest : 0
      if (h < wet + 0.4) what = g.lava ? lava : water
      else if (g.lava && h < wet + 6 && g.shape.mask(i * zoneStep - half, j * zoneStep - half, h) > 0.72)
        what = lava
      else if (i > 1 && j > 1 && i < n - 2 && j < n - 2) {
        const top = h + 11
        if (
          wall(k, 1) > top ||
          wall(k, n) > top ||
          wall(k, n + 1) > top ||
          wall(k, n - 1) > top ||
          wall(k, 2) > top ||
          wall(k, n * 2) > top
        )
          what = cave
      }
      area[k] = what
      soil[k * 4 + 1] = 255 * smooth(1, 7, leaves[k])
      soil[k * 4 + 2] = 255 * smooth(wet + 11, wet + 1.5, h)
    }
  const around = (c: { x: number; z: number }, reach: number, paint: (k: number, d: number) => void) => {
    const lo = (v: number) => Math.max(0, Math.ceil((v - reach + half) / zoneStep)),
      hi = (v: number) => Math.min(n - 1, Math.floor((v + reach + half) / zoneStep))
    for (let j = lo(c.z); j <= hi(c.z); j++)
      for (let i = lo(c.x); i <= hi(c.x); i++)
        paint(j * n + i, dist(i * zoneStep - half - c.x, j * zoneStep - half - c.z))
  }
  for (const s of g.sites) {
    const night = !!dark[g.id]?.includes(s.id)
    if (night || s.kind === 'ruin')
      around(s, s.r + 70, (k, d) => {
        if (s.kind === 'ruin' && d < s.r + 8) area[k] = ruin
        else if (night && d < s.r + 70 && area[k] !== ruin && area[k] !== water) area[k] = gloom
      })
  }
  for (const f of fronts)
    around(f, f.r + 34, (k, d) => {
      soil[k * 4] = Math.max(soil[k * 4], 255 * smooth(f.r + 34, f.r * 0.45, d))
      if (d < f.r + 6) area[k] = front
    })
  for (const t of g.towns)
    around(t, t.r + 30, (k, d) => {
      const soot = 255 * smooth(t.r + 30, t.r * 0.6, d)
      soil[k * 4 + 3] = Math.max(soil[k * 4 + 3], soot)
      soil[k * 4] = Math.max(soil[k * 4], soot * 0.3) // towns keep a few burnt corners
      if (d < t.r + 8) area[k] = town
    })
  made.set(g.id, (out = { fronts, area, soil }))
  return out
}
const cellOf = (x: number, z: number) => {
  const i = Math.min(zoneSide - 1, Math.max(0, Math.round((x + half) / zoneStep))),
    j = Math.min(zoneSide - 1, Math.max(0, Math.round((z + half) / zoneStep)))
  return j * zoneSide + i
}
export const areaAt = (id: PlanetId, x: number, z: number): Area =>
  areas[zones(ground(id)).area[cellOf(x, z)]]
export const warAt = (g: Ground, x: number, z: number) => zones(g).soil[cellOf(x, z) * 4] / 255
