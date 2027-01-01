import { expect, test, describe } from 'vitest'
import { planetIds } from './data'
import { Ground, ground, half, side, step } from './ground'

const worlds = planetIds.map((id) => ({ id, g: ground(id) }))
describe.each(worlds)('$id', ({ id, g }) => {
  test('is complete and uses the ids the server expects', () => {
    expect(g.towns.map((t) => t.id)).toEqual([0, 1, 2].map((i) => id + ':' + i))
    const ids = g.spots.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const t of g.towns) {
      for (const k of ['beacon', 'cage', 'vault', 'buyer']) expect(ids).toContain(k + ':' + t.id)
      for (let i = 0; i < 3; i++) expect(ids).toContain('relay:' + t.id + ':' + i)
      expect(t.relays).toHaveLength(3)
      expect(t.guards.length).toBeGreaterThanOrEqual(10)
      expect(t.folk.length).toBeGreaterThanOrEqual(14)
    }
    for (let i = 0; i < 3; i++) expect(ids).toContain('relic:' + id + ':' + i)
    expect(g.sites.length).toBeGreaterThanOrEqual(7)
    for (const s of g.sites) expect(s.posts.length).toBeGreaterThanOrEqual(7)
    expect(
      g.spots.filter((s) => ['egg', 'lore', 'secret'].includes(s.kind) && s.text).length,
    ).toBeGreaterThanOrEqual(6)
    const rides = g.spots.filter((s) => s.kind === 'speeder')
    expect(
      rides.filter((s) => s.n === 0 && Math.hypot(s.x - g.pad.x, s.z - g.pad.z) < 40).length,
    ).toBeGreaterThanOrEqual(2)
    for (const t of g.towns) expect(rides.some((s) => Math.hypot(s.x - t.x, s.z - t.z) < 110)).toBe(true)
  })
  test('builds the same ground twice, quickly', () => {
    const t = performance.now(),
      again = new Ground(id)
    expect(performance.now() - t).toBeLessThan(900) // about 250 ms on its own
    expect(again.heights).toEqual(g.heights)
    expect(again.spots).toEqual(g.spots)
    expect(again.plants.length).toBe(g.plants.length)
  })
  test('people and things stand in free, dry places', () => {
    const bad: string[] = []
    const check = (name: string, x: number, z: number, y: number) => {
      if (Math.abs(x) > 1150 || Math.abs(z) > 1150) bad.push(name + ' outside')
      if (g.water !== null && y < g.water + 0.3) bad.push(name + ' under water ' + y.toFixed(1))
      if (Math.abs(g.floor(x, z, y) - y) > 0.01) bad.push(name + ' not on the floor')
      if (g.blocked(x, z, y + 0.56, y + 1.8, 0.35)) bad.push(name + ' in a solid')
    }
    for (const s of g.spots) check(s.id, s.x, s.z, s.y!)
    for (const t of g.towns)
      for (const [i, q] of [...t.guards, ...t.folk].entries()) check(t.id + ' post ' + i, q.x, q.z, q.y!)
    for (const t of g.sites)
      for (const [i, q] of t.posts.entries()) check(t.id + ' post ' + i, q.x, q.z, q.y!)
    expect(bad.join('\n')).toBe('')
  })
  test('everything can be reached', () => {
    const seen = reach(g)
    const bad = [
      ...g.spots.map((s) => ({ n: s.id, x: s.x, z: s.z, y: s.y! })),
      ...g.towns.flatMap((t) =>
        [...t.guards, ...t.folk].map((q, i) => ({ n: t.id + ' post ' + i, x: q.x, z: q.z, y: q.y! })),
      ),
      ...g.sites.flatMap((t) => t.posts.map((q, i) => ({ n: t.id + ' post ' + i, x: q.x, z: q.z, y: q.y! }))),
    ]
      .filter((q) => !seen(q.x, q.z, q.y))
      .map((q) => q.n + ' @' + [q.x, q.y, q.z].map(Math.round))
    expect(bad.join('\n')).toBe('')
  })
  test('floor, slide and ray agree with the terrain', () => {
    for (let i = 0; i < 400; i++) {
      const x = Math.sin(i * 7.13) * 1100,
        z = Math.cos(i * 3.71) * 1100,
        h = g.height(x, z)
      expect(g.floor(x, z, h + 0.1)).toBeGreaterThanOrEqual(h)
      const top = 400 - g.ray(x, 400, z, 0, -1, 0, 800)
      expect(top).toBeGreaterThan(h - 0.3)
      const to = g.slide({ x, y: h, z }, { x: x + 0.2, z }, 0.4, 1.8)
      expect(Number.isFinite(to.x + to.z)).toBe(true)
    }
    const i = 300 * side + 200
    expect(g.height(200 * step - half, 300 * step - half)).toBeCloseTo(g.heights[i], 3)
  })
  test('walls stop people and shots', () => {
    const t = g.towns[0],
      s = g.solids(t.x, t.z, 90).find((q) => !q.r && !q.thin && q.w! > 1.4 && q.y1 - q.y0 > 3)!
    const nx = Math.sin(s.yaw ?? 0),
      nz = Math.cos(s.yaw ?? 0),
      y = s.y0 + 1.5
    expect(g.ray(s.x + nx * 1.2, y, s.z + nz * 1.2, -nx, 0, -nz, 50)).toBeLessThan(1.3)
    expect(g.blocked(s.x, s.z, y, y + 1, 0.3)).toBe(true)
  })
})
// Flood fill on a 1.5 m lattice with several levels per cell. Water is crossed by skimmer, which needs a low shore.
function reach(g: Ground) {
  const size = 1.25,
    n = Math.ceil(2300 / size),
    levels = new Map<number, number[]>(),
    queue: number[] = []
  const push = (i: number, j: number, y: number) => {
    const k = j * n + i,
      l = levels.get(k)
    if (!l) levels.set(k, [y])
    else {
      if (l.some((v) => Math.abs(v - y) < 0.3)) return
      l.push(y)
    }
    queue.push(i, j, y)
  }
  const at = (i: number) => i * size - 1150
  const pi = Math.round((g.pad.x + 1150) / size),
    pj = Math.round((g.pad.z + 1150) / size)
  push(pi, pj, g.floor(g.pad.x, g.pad.z, g.height(g.pad.x, g.pad.z) + 1))
  for (let q = 0; q < queue.length; q += 3) {
    const i = queue[q],
      j = queue[q + 1],
      y = queue[q + 2],
      x = at(i),
      z = at(j)
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const a = i + di,
        b = j + dj
      if (a < 0 || b < 0 || a >= n || b >= n) continue
      const tx = at(a),
        tz = at(b)
      let f = g.floor(tx, tz, y + 0.5) // two small steps or a slope, with a jump
      if (g.water !== null && f < g.water) {
        if (g.lava) continue
        f = g.water
      }
      if (f - y > 1.6 || y - f > 8) continue
      if (
        g.blocked((x + tx) / 2, (z + tz) / 2, Math.max(y, f) + 0.6, Math.max(y, f) + 1.7, 0.25) ||
        g.blocked(tx, tz, f + 0.6, f + 1.7, 0.25)
      )
        continue
      push(a, b, f)
    }
  }
  const coarse = (x: number, z: number, y: number) => {
    const ci = Math.round((x + 1150) / size),
      cj = Math.round((z + 1150) / size)
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++)
        if (
          levels.get((cj + dj) * n + ci + di)?.some((v) => Math.abs(v - y) < 0.5) &&
          !g.blocked(at(ci + di) / 2 + x / 2, at(cj + dj) / 2 + z / 2, y + 0.6, y + 1.7, 0.25)
        )
          return true
    return false
  }
  // Narrow spots fall between lattice points. Look for a way out in small steps.
  return (x: number, z: number, y: number) => {
    const seen = new Set<string>(),
      list: [number, number, number][] = [[0, 0, y]]
    for (let q = 0; q < list.length && q < 9000; q++) {
      const [i, j, f] = list[q],
        px = x + i * 0.25,
        pz = z + j * 0.25
      if (q % 8 === 0 && coarse(px, pz, f)) return true
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const a = i + di,
          b = j + dj,
          k = a + '/' + b
        if (Math.abs(a) > 60 || Math.abs(b) > 60 || seen.has(k)) continue
        const h = g.floor(x + a * 0.25, z + b * 0.25, f)
        if (Math.abs(h - f) > 0.6 || g.blocked(x + a * 0.25, z + b * 0.25, h + 0.6, h + 1.7, 0.3)) continue
        seen.add(k)
        list.push([a, b, h])
      }
    }
    return false
  }
}
