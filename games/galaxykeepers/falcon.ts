// The Million Falcon: a saucer hull with mandibles and an offset cockpit, and a round cabin that follows
// the floor plan in layout.ts. Walls, coves and ceilings all grow out of that same plan.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rng } from '../common/net'
import { Clay, type Finish } from './clay'
import { liveries } from './data'
import {
  along,
  amber,
  cable,
  cage,
  clonePod,
  commsBank,
  crt,
  dark,
  grey,
  gunStations,
  hazard,
  iron,
  mixtape,
  pilotSeat,
  plate,
  rampControls,
  shieldRelay,
  sign,
  soft,
  soot,
  starTable,
  steel,
  stencil,
  suits,
  tape,
  teleFrame,
  tone,
  weaponBench,
  type P3,
} from './fittings'
import { deck as f, falcon as q, middle, plan, sofa } from './layout'
import { Skin, sweep } from './sculpt'

type P2 = [x: number, z: number]
const tau = Math.PI * 2
const mix = (a: number, b: number, t: number) => a + (b - a) * t
// Draw something at another place of the deck, turned around its own spot.
const move = (c: Clay, from: P2, to: P2, turn: number, draw: () => void) =>
  c.at(to[0], 0, to[1], 0, turn, 0, () => c.at(-from[0], 0, -from[1], 0, 0, 0, draw))

// ---- Walls and ceilings from the plan ----
const brow = 2.25 // where the wall starts to curve over, above the deck
const canopy = (x: number, z: number) => x > 7 && z < -9.9 // glass instead of plating
const crown = (depth: number) => {
  const u = Math.min(1, Math.max(0, depth) / 0.55)
  return brow + 0.5 * Math.sqrt(1 - (1 - u) ** 2) + 0.38 * (1 - Math.exp(-Math.max(0, depth - 0.55) * 0.7))
}
const inward = (x: number, z: number): P2 => {
  const e = 0.03,
    a = plan(x - e, z) - plan(x + e, z),
    b = plan(x, z - e) - plan(x, z + e),
    l = Math.hypot(a, b) || 1
  return [a / l, b / l]
}
type Loop = { at: P2[]; long: number }
const step = 0.1,
  x0 = -10,
  z0 = -13,
  cols = 212,
  rows = 205
const shut = (x: number, z: number) => Math.max(plan(x, z), z - 7.32)
// Marching squares. Each cell hands out the outline of its floor, walked with the floor on the left.
function outline(size: number, each: (corners: { x: number; z: number; edge: string }[]) => void) {
  const nx = Math.round((cols * step) / size),
    nz = Math.round((rows * step) / size),
    v = new Float32Array((nx + 1) * (nz + 1))
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) v[i + j * (nx + 1)] = shut(x0 + i * size, z0 + j * size)
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const ring = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ],
        d = ring.map(([a, b]) => v[a + b * (nx + 1)])
      if (d.every((k) => k >= 0)) continue
      const out: { x: number; z: number; edge: string }[] = []
      ring.forEach(([a, b], k) => {
        const [a1, b1] = ring[(k + 1) % 4],
          e = d[(k + 1) % 4]
        if (d[k] < 0) out.push({ x: x0 + a * size, z: z0 + b * size, edge: `n${a},${b}` })
        if (d[k] < 0 === e < 0) return
        const t = d[k] / (d[k] - e)
        out.push({
          x: x0 + mix(a, a1, t) * size,
          z: z0 + mix(b, b1, t) * size,
          edge: `e${Math.min(a, a1)},${Math.min(b, b1)},${a === a1 ? 'z' : 'x'}`,
        })
      })
      each(out)
    }
}
function loops(): Loop[] {
  const next = new Map<string, string>(),
    at = new Map<string, P2>()
  outline(step, (cell) => {
    cell.forEach((a, k) => {
      const b = cell[(k + 1) % cell.length]
      if (a.edge[0] !== 'e' || b.edge[0] !== 'e') return
      next.set(a.edge, b.edge)
      at.set(a.edge, [a.x, a.z])
      at.set(b.edge, [b.x, b.z])
    })
  })
  const out: Loop[] = []
  while (next.size) {
    const first = next.keys().next().value!
    let key: string | undefined = first
    const ring: P2[] = []
    while (key !== undefined && next.has(key)) {
      const to: string = next.get(key)!
      next.delete(key)
      ring.push(at.get(to)!)
      key = to
    }
    if (ring.length < 12) continue
    // Even spacing, so panels do not bunch up where the grid cut the wall finely.
    let long = 0
    const sum = ring.map((p, k) => {
      const o = ring[(k + ring.length - 1) % ring.length]
      return (long += k ? Math.hypot(p[0] - o[0], p[1] - o[1]) : 0)
    })
    long += Math.hypot(ring[0][0] - ring.at(-1)![0], ring[0][1] - ring.at(-1)![1])
    const n = Math.round(long / 0.1)
    let k = 0
    out.push({
      long,
      at: Array.from({ length: n }, (_, i) => {
        const s = (i / n) * long
        while (k < ring.length - 1 && sum[k + 1] <= s) k++
        const a = ring[k],
          b = ring[(k + 1) % ring.length],
          t = (s - sum[k]) / ((sum[k + 1] ?? long) - sum[k] || 1)
        return [mix(a[0], b[0], t), mix(a[1], b[1], t)] as P2
      }),
    })
  }
  return out
}
const along1 = (l: Loop, s: number): P2 => {
  const n = l.at.length,
    u = ((((s / l.long) % 1) + 1) % 1) * n,
    i = Math.floor(u) % n,
    a = l.at[i],
    b = l.at[(i + 1) % n]
  return [mix(a[0], b[0], u - Math.floor(u)), mix(a[1], b[1], u - Math.floor(u))]
}
// A cushion that hugs the wall between two distances along it.
function pad(
  c: Clay,
  l: Loop,
  s0: number,
  s1: number,
  y0: number,
  y1: number,
  color: number,
  thick: number,
  fin: Finish,
  off = 0,
) {
  const k = new Skin(),
    nu = Math.max(3, Math.round((s1 - s0) / 0.16)) + 2,
    round = Math.min(0.3, 0.07 / (s1 - s0)),
    high = Math.min(0.3, 0.07 / (y1 - y0))
  // Rows crowd toward the edges, where the cushion rolls over.
  const us = [
      0,
      round * 0.35,
      ...Array.from({ length: nu - 1 }, (_, i) => mix(round, 1 - round, i / (nu - 2))),
    ],
    vs = [0, high * 0.35, high, 0.5, 1 - high, 1 - high * 0.35, 1]
  us.push(1 - round * 0.35, 1)
  const swell = (t: number, edge: number) => {
    const m = Math.min(1, Math.min(t, 1 - t) / edge)
    return Math.sqrt(1 - (1 - m) ** 2)
  }
  for (const u of us) {
    const [x, z] = along1(l, mix(s0, s1, u)),
      [nx, nz] = inward(x, z)
    for (const v of vs) {
      const d = off + thick * swell(u, round) * swell(v, high)
      k.add(x + nx * d, f + mix(y0, y1, v), z + nz * d, color, fin)
    }
  }
  const h = vs.length
  for (let i = 0; i < us.length - 1; i++)
    for (let j = 0; j < h - 1; j++) k.quad(i * h + j, (i + 1) * h + j, (i + 1) * h + j + 1, i * h + j + 1)
  k.into(c)
}
// ---- Cabin ----
const bone = 0xb4ab97,
  ash = 0x6d6b64,
  coal = 0x2a2d31,
  rust = 0x8f4526
const leather: Finish = { rough: 0.55, metal: 0.02 }
type Zone = 'hold' | 'lounge' | 'pods' | 'engine' | 'bunks' | 'front' | 'nose' | 'ring' | 'well' | 'link'
// Hang something on the wall of a round room. Angle 0 points at +x and grows toward +z.
function wallOf(c: Clay, o: { x: number; z: number; r: number }, a: number, y: number, draw: () => void) {
  const [u, v] = [Math.cos(a), Math.sin(a)]
  c.at(o.x + u * (o.r - 0.13), f + y, o.z + v * (o.r - 0.13), 0, Math.atan2(-u, -v), 0, draw)
}
const near = (x: number, z: number, o: { x: number; z: number; r: number }) =>
  Math.hypot(x - o.x, z - o.z) < o.r
function zone(x: number, z: number): Zone {
  const r = Math.hypot(x, z - middle)
  if (r < 2.4) return 'well'
  if (x > 7.9 && z < -6.05) return 'nose'
  if (near(x, z, q.lounge)) return 'lounge'
  if (near(x, z, q.deckhouse)) return 'pods'
  if (near(x, z, q.engine)) return 'engine'
  if (near(x, z, q.bunks)) return 'bunks'
  if (Math.abs(x) < 2.8 && z > 0.72) return 'hold'
  if (r < 4.8) return 'ring'
  return z < -7.4 && x < 4 ? 'front' : 'link'
}
export function falconCabin() {
  const c = new Clay(),
    r = rng(8119),
    grimy = (hex: number, k = 1) => tone(hex, k * (0.74 + r() * 0.32)),
    walls = loops()
  // ---- Floor ----
  const ground = new Skin(),
    roof = new Skin(),
    low = new Map<string, number>(),
    high = new Map<string, number>()
  outline(0.2, (cell) => {
    const a = cell.map((p) => {
      if (!low.has(p.edge))
        low.set(p.edge, ground.add(p.x, f + 0.004, p.z, 0x2b2e32, { metal: 0.35, rough: 0.6 }))
      return low.get(p.edge)!
    })
    for (let i = 1; i < a.length - 1; i++) ground.i.push(a[0], a[i + 1], a[i])
    if (cell.some((p) => canopy(p.x, p.z))) return
    const b = cell.map((p) => {
      if (!high.has(p.edge)) {
        const depth = p.edge[0] === 'e' ? 0 : Math.max(0, -plan(p.x, p.z)),
          shade = depth < 0.3 ? 0.8 : 0.62 + 0.1 * Math.sin(p.x * 3.1) * Math.sin(p.z * 2.7)
        high.set(p.edge, roof.add(p.x, f + crown(depth), p.z, tone(bone, shade), { rough: 0.8 }))
      }
      return high.get(p.edge)!
    })
    for (let i = 1; i < b.length - 1; i++) roof.i.push(b[0], b[i], b[i + 1])
  })
  ground.into(c)
  roof.into(c)
  const tread: Finish = { metal: 0.3, rough: 0.5 }
  // Deck plates: rings of them in the round rooms, rows in the straight ones.
  const tiles = new Skin()
  const clear = (pts: P2[], of: Zone) => pts.every(([x, z]) => plan(x, z) < -0.04 && zone(x, z) === of)
  const polar = (
    cx: number,
    cz: number,
    r0: number,
    r1: number,
    n: number,
    of: Zone,
    color: () => number,
  ) => {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * tau + 0.012 / r1,
        a1 = ((i + 1) / n) * tau - 0.012 / r1,
        m = Math.max(2, Math.ceil(((a1 - a0) * r1) / 0.25)),
        edge = Array.from({ length: m + 1 }, (_, k) => mix(a0, a1, k / m)),
        p = (a: number, d: number): P2 => [cx + Math.cos(a) * d, cz + Math.sin(a) * d]
      if (!clear([p(a0, r0), p(a1, r0), p(a0, r1), p(a1, r1)], of)) continue
      const hue = color(),
        ids = edge.flatMap((a) =>
          [p(a, r0 + 0.012), p(a, r1 - 0.012)].map(([x, z]) => tiles.add(x, f + 0.022, z, hue, tread)),
        )
      for (let k = 0; k < m; k++) tiles.quad(ids[k * 2], ids[k * 2 + 2], ids[k * 2 + 3], ids[k * 2 + 1])
    }
  }
  const grid = (w: number, d: number, of: Zone, color: (x: number, z: number) => number) => {
    for (let z = -12.6; z < 7.4; z += d)
      for (let x = -9.9; x < 11; x += w) {
        const a = x + 0.012,
          b = x + w - 0.012,
          e = z + 0.012,
          g = z + d - 0.012
        if (
          !clear(
            [
              [a, e],
              [b, e],
              [b, g],
              [a, g],
            ],
            of,
          )
        )
          continue
        const hue = color((a + b) / 2, (e + g) / 2)
        const at = (px: number, pz: number) => tiles.add(px, f + 0.022, pz, hue, tread)
        tiles.quad(at(a, e), at(a, g), at(b, g), at(b, e))
      }
  }
  const steelish = () => grimy(r() > 0.92 ? 0x5d4636 : 0x565a5e)
  for (const [k, d, n] of [
    [2.42, 2.98, 26],
    [3.0, 3.9, 30],
    [3.92, 4.78, 38],
  ])
    polar(0, middle, k, d, n, 'ring', () => (k === 3 ? grimy(0x494d52) : steelish()))
  for (let i = 0; i < 4; i++)
    polar(q.lounge.x, q.lounge.z, i * 0.74, i * 0.74 + 0.72, [6, 12, 18, 24][i], 'lounge', () =>
      grimy([0x4b3f36, 0x5a4a3e][i % 2]),
    )
  for (const [o, of] of [
    [q.deckhouse, 'pods'],
    [q.engine, 'engine'],
    [q.bunks, 'bunks'],
  ] as const)
    for (let i = 0; i < 3; i++)
      polar(o.x, o.z, i * o.r * 0.31, (i + 1) * o.r * 0.31 - 0.02, [6, 12, 18][i], of, steelish)
  grid(0.7, 0.55, 'hold', (x) => grimy(Math.abs(x) < 0.9 ? 0x44484d : 0x5c6064))
  grid(0.5, 0.5, 'link', steelish)
  grid(0.55, 0.9, 'nose', steelish)
  grid(0.62, 0.62, 'front', steelish)
  grid(0.3, 0.3, 'well', () => grimy(0x3c4045))
  tiles.into(c)
  // ---- Walls: a dark shell with a kick plate, two rows of cushions and a light rail ----
  for (const l of walls) {
    const n = Math.max(6, Math.round(l.long / 0.86)),
      w = l.long / n
    for (let i = 0; i < n; i++) {
      const a = i * w,
        b = a + w,
        [x, z] = along1(l, a + w / 2)
      if (z > 7.15) continue
      const glass = canopy(x, z),
        top = glass ? 0.92 : brow,
        g = 0.022
      pad(c, l, a, b, 0, top + 0.02, 0x17191c, 0, { rough: 0.8 })
      pad(c, l, a + g, b - g, 0.02, 0.26, grimy(coal, 1.2), 0.05, { metal: 0.5, rough: 0.5 })
      if (glass) {
        pad(c, l, a + g, b - g, 0.3, 0.88, grimy(ash), 0.06, leather)
        continue
      }
      const lot = r(),
        where = zone(x + inward(x, z)[0] * 0.4, z + inward(x, z)[1] * 0.4),
        bare = lot < (where === 'engine' ? 0.5 : where === 'lounge' ? 0 : 0.17)
      pad(c, l, a + g, b - g, 0.3, 0.98, grimy(where === 'lounge' ? 0x5a3b2a : ash), 0.085, leather)
      pad(c, l, a, b, 1.0, 1.1, grimy(where === 'engine' ? 0x3d4a55 : rust), 0.045, {
        metal: 0.3,
        rough: 0.5,
      })
      if (bare) {
        // A missing cushion shows the plumbing behind it.
        const [nx, nz] = inward(x, z),
          turn = Math.atan2(nx, nz)
        c.at(x, f, z, 0, turn, 0, () => {
          for (let k = 0; k < 5; k++)
            c.tube(
              [0x7a4426, 0x565c65, 0x8a8f96, 0x5e1f16][Math.floor(r() * 4)],
              -0.32 + k * 0.16,
              1.63,
              0.03,
              0.06 + r() * 0.05,
              1.02,
              0.07,
              { ...steel, sides: 7 },
            )
          for (let k = 0; k < 3; k++)
            c.box(grimy(iron), -0.2 + r() * 0.4, 1.3 + k * 0.3, 0.06, 0.16 + r() * 0.2, 0.12, 0.08, {
              ...steel,
              bevel: 0.015,
            })
          c.box([0x55ff8c, 0xffa33c, 0xff4a30][Math.floor(r() * 3)], 0.1, 1.95, 0.085, 0.05, 0.03, 0.02, {
            glow: 1.8,
            bevel: 0,
          })
        })
      } else {
        const m = 1.62
        pad(c, l, a + g, b - g, 1.13, m - 0.012, grimy(bone), 0.1, leather)
        pad(c, l, a + g, b - g, m + 0.012, 2.08, grimy(bone), 0.1, leather)
      }
      pad(c, l, a, b, 2.1, brow + 0.03, grimy(0x3b3f45), 0.13, { metal: 0.5, rough: 0.5 })
      if (i % 2 === 0)
        pad(
          c,
          l,
          a + 0.12,
          b - 0.12,
          2.115,
          2.16,
          where === 'engine' ? 0x6ab8ff : 0xffd9a6,
          0.02,
          { glow: 1.5 },
          0.125,
        )
    }
  }
  // ---- Padded ribs: round arches that follow the section of the corridor ----
  const rib = (x: number, z: number, ax: number, az: number, color = bone) => {
    const reach = (s: number) => {
      let d = 0
      while (d < 2 && plan(x + ax * d * s, z + az * d * s) < 0) d += 0.01
      return d
    }
    const a = reach(-1),
      b = reach(1)
    if (a > 1.7 || b > 1.7 || a + b < 1) return
    const half = (a + b) / 2,
      cx = x + (ax * (b - a)) / 2,
      cz = z + (az * (b - a)) / 2,
      path: P3[] = []
    const put = (u: number, y: number) => path.push([cx + ax * u, f + y, cz + az * u])
    const inset = 0.13
    for (const y of [0, 0.7, 1.4, brow - 0.1]) put(-half + inset, y)
    for (let i = 1; i < 12; i++) {
      const u = -Math.cos((i / 12) * Math.PI) * (half - inset)
      put(u, crown(half - Math.sqrt(u * u + 0.05) + 0.02) - 0.06)
    }
    for (const y of [brow - 0.1, 1.4, 0.7, 0]) put(half - inset, y)
    const hue = grimy(color, 1.1)
    for (const [o, t, k] of [
      [0, 0.13, hue],
      [-0.15, 0.07, 0x24272b],
      [0.15, 0.07, 0x24272b],
    ])
      sweep(
        c,
        path.map(([px, y, pz]) => [px - az * o, y, pz + ax * o]),
        [t, t],
        k,
        { ...leather, seg: 8, sub: 1, up: [-az, 0, ax] },
      )
  }
  const mid = (q.ring[0] + q.ring[1]) / 2
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * tau + 0.06,
      x = Math.cos(a),
      z = Math.sin(a)
    rib(x * mid, middle + z * mid, x, z)
  }
  for (const x of [4.95, 5.95, 6.95]) rib(x, q.tunnel, 0, 1)
  for (const z of [-6.3, -7.3, -8.3]) rib(q.cockpit.x, z, 1, 0)
  for (const [room, from] of [
    [q.deckhouse, [-3, middle + 2.6]],
    [q.engine, [3, middle + 2.6]],
    [q.bunks, [3.8, middle + 0.5]],
  ] as [typeof q.engine, P2][]) {
    // Around each doorway.
    const dx = from[0] - room.x,
      dz = from[1] - room.z,
      l = Math.hypot(dx, dz)
    rib(room.x + (dx / l) * (room.r + 0.02), room.z + (dz / l) * (room.r + 0.02), -dz / l, dx / l, rust)
  }
  rib(0, middle - 4.95, 1, 0, rust)
  rib(-3, middle + 5, 0, 1, rust)
  // ---- Ladder well ----
  for (const [y, up] of [
    [f + 0.03, 1],
    [f + crown(1.7) - 0.02, -1],
  ])
    c.at(0, y, middle, up < 0 ? Math.PI : 0, 0, 0, () => {
      c.tube(0x33383e, 0, 0.01, 0, 1.3, 0.05, 1.3, { ...steel, sides: 28 })
        .ring(0x6d727a, 0, 0.04, 0, 0.6, 0.035, { ...steel, rot: along })
        .ring(0x86ffd0, 0, 0.045, 0, 0.5, 0.014, { glow: 1.6, rot: along })
      for (let i = 0; i < 8; i++)
        c.at(0, 0.045, 0, 0, (i * tau) / 8, 0, () =>
          c.box(i % 2 ? 0x474c54 : 0x555b63, 0, 0, 0.27, 0.19, 0.02, 0.36, { ...steel, bevel: 0.006 }),
        )
    })
  for (const s of [-1, 1]) {
    move(c, [s * 3.32, s < 0 ? -1.2 : 0.95], [s * 1.5, middle], 0, () => gunStations(c, r, s))
    // Rungs on the curved wall beside each station.
    const a = s > 0 ? -0.72 : Math.PI - 0.72
    c.at(Math.cos(a) * 1.5, f, middle + Math.sin(a) * 1.5, 0, Math.PI / 2 - a + Math.PI, 0, () => {
      for (const k of [-0.19, 0.19]) c.limb(0x9aa0a8, [k, 0.05, 0], [k, 2.9, 0], 0.026, 0.026, steel)
      for (let i = 0; i < 10; i++)
        c.limb(0x9aa0a8, [-0.19, 0.25 + i * 0.28, 0], [0.19, 0.25 + i * 0.28, 0], 0.02, 0.02, {
          ...steel,
          plain: true,
        })
    })
  }
  // ---- Lounge ----
  const { lounge, table } = q
  const seats = 15
  for (let i = 0; i < seats; i++) {
    const a = mix(sofa.from, sofa.to, (i + 0.5) / seats),
      wide = ((sofa.to - sofa.from) / seats) * 2.62
    c.at(lounge.x, f, lounge.z, 0, Math.PI / 2 - a, 0, () => {
      c.box(0x2b2320, 0, 0.14, 2.62, wide * 1.02, 0.28, 0.74, { ...plate, bevel: 0.02 })
      c.box(grimy(0x7a3a24, 1.05), 0, 0.37, 2.58, wide - 0.012, 0.19, 0.78, { ...leather, bevel: 0.07 })
      c.box(grimy(0x7a3a24, 1.05), 0, 0.74, 2.9, wide * 1.06, 0.6, 0.18, {
        ...leather,
        bevel: 0.07,
        rot: [0.14, 0, 0],
      })
      c.box(0x1e1a18, 0, 0.08, 2.24, wide, 0.03, 0.02, { glow: 0 })
      if (i % 2) c.box(0xffb060, 0, 0.2, 2.245, wide * 0.7, 0.018, 0.012, { glow: 1.4, bevel: 0 })
    })
  }
  c.at(table.x, f, table.z, 0, 0, 0, () => {
    c.tube(0x2b2f35, 0, 0.3, 0, 0.7, 0.6, 0.7, { ...steel, sides: 20, top: 0.36 })
      .tube(0x4a4e55, 0, 0.04, 0, 1.1, 0.07, 1.1, { ...steel, sides: 24 })
      .tube(0x8d8a80, 0, 0.7, 0, 1.6, 0.13, 1.6, { ...steel, sides: 36, bevel: 0.04 })
      .ring(0x58ffd0, 0, 0.768, 0, 0.72, 0.01, { glow: 1.6, rot: along })
    // A round board in three rings of light and dark cells.
    const board = new Skin()
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 16; i++) {
        const light = (i + k) % 2,
          hue = light ? 0x8fdcc2 : 0x10201c,
          fin: Finish = { glow: light ? 0.5 : 0, rough: 0.3 },
          a = (i / 16) * tau,
          b = ((i + 1) / 16) * tau,
          d0 = 0.16 + k * 0.17,
          d1 = d0 + 0.16
        const v = (t: number, d: number) => board.add(Math.cos(t) * d, 0.772, Math.sin(t) * d, hue, fin)
        board.quad(v(a, d0), v(b, d0), v(b, d1), v(a, d1))
      }
    board.into(c)
    // Hologram pieces: small beasts that glare at each other.
    for (let i = 0; i < 7; i++) {
      const a = i * 2.3 + 0.4,
        d = 0.25 + (i % 3) * 0.17,
        hue = i % 2 ? 0x58ffd0 : 0xffb45a,
        k = 0.8 + (i % 4) * 0.13,
        fin: Finish = { glow: 0.85 }
      c.at(
        Math.cos(a) * d,
        0.775,
        Math.sin(a) * d,
        0,
        a * 1.7,
        0,
        () => {
          c.cone(tone(hue, 0.5), 0, 0.05, 0, 0.11, 0.1, 0.11, fin).ball(
            tone(hue, 0.6),
            0,
            0.13,
            0,
            0.1,
            0.13,
            0.09,
            fin,
          )
          c.ball(tone(hue, 0.9), 0, 0.21, -0.03, 0.075, 0.065, 0.08, fin)
          for (const s of [-1, 1]) {
            if (i % 3)
              c.cone(tone(hue, 0.9), s * 0.035, 0.26, -0.02, 0.025, 0.07, 0.025, {
                ...fin,
                rot: [0, 0, -s * 0.5],
              })
            c.limb(
              tone(hue, 0.6),
              [s * 0.045, 0.15, 0],
              [s * 0.1, 0.1 + (i % 2) * 0.09, -0.05],
              0.018,
              0.012,
              { ...fin, plain: true },
            )
          }
        },
        k,
      )
    }
    for (let i = 0; i < 4; i++)
      c.at(0, 0.7, 0, 0, (i * tau) / 4 + 0.3, 0, () =>
        c
          .box(0x33383e, 0, 0, 0.8, 0.26, 0.07, 0.05, plate)
          .box(0xffa33c, -0.05, 0.01, 0.83, 0.04, 0.03, 0.01, { glow: 1.5, bevel: 0 })
          .box(0x55ff8c, 0.05, 0.01, 0.83, 0.04, 0.03, 0.01, { glow: 1.5, bevel: 0 }),
      )
  })
  const over = f + crown(3)
  c.tube(0x3a3e44, lounge.x, over - 0.06, lounge.z, 2.3, 0.14, 2.3, { ...steel, sides: 32 })
    .ring(0xffcf94, lounge.x, over - 0.14, lounge.z, 0.86, 0.035, { glow: 2, rot: along })
    .tube(0x1d2023, lounge.x, over - 0.13, lounge.z, 1.2, 0.05, 1.2, { ...steel, sides: 24 })
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * tau
    c.limb(
      grimy(bone),
      [lounge.x + Math.cos(a) * 1.15, over - 0.08, lounge.z + Math.sin(a) * 1.15],
      [lounge.x + Math.cos(a) * 2.35, f + crown(0.7), lounge.z + Math.sin(a) * 2.35],
      0.05,
      0.07,
      leather,
    )
  }
  c.at(-0.3, 0, -2.79, 0, Math.PI / 2, 0, () => mixtape(c))
  c.tube(0xb9b3a4, table.x + 0.5, f + 0.82, table.z + 0.32, 0.08, 0.1, 0.08, { rough: 0.4 })
  c.tube(0x8a2418, table.x - 0.3, f + 0.82, table.z - 0.52, 0.07, 0.11, 0.07, { rough: 0.4 })
  // ---- Hold ----
  rampControls(c)
  move(c, [-3.42, 6.27], [-2.68, 5.1], 0, () => suits(c))
  c.at(0, f + 0.034, 6.98, -Math.PI / 2, 0, 0, () => tape(c, 0, 0, 0.004, 3.1, 0.22, 0.012))
  for (const s of [-1, 1]) {
    c.at(s * 1.72, f + 1.35, 7.1, 0, Math.PI, Math.PI / 2, () => tape(c, 0, 0, 0, 2.7, 0.16, 0.12))
    c.box(0x33383e, s * 1.78, f + 1.4, 7.16, 0.28, 2.8, 0.2, plate)
    cage(c, s * 2.36, f + 2.2, 6.3)
  }
  c.box(0x33383e, 0, f + 2.95, 7.2, 3.6, 0.5, 0.3, { ...steel, bevel: 0.05 })
  c.at(0, f + 2.86, 7.04, 0, Math.PI, 0, () => tape(c, 0, 0, 0, 3.2, 0.14, 0.03))
  for (const z of [1.5, 5.75]) c.box(tone(hazard, 0.6), 1.9, f + 0.028, z, 1.6, 0.01, 0.07, soft)
  for (const x of [1.1, 2.68]) c.box(tone(hazard, 0.6), x, f + 0.028, 3.62, 0.07, 0.01, 4.2, soft)
  // Cargo net over the right wall.
  c.at(2.66, f + 1.35, 3.6, 0, -Math.PI / 2, 0, () => {
    for (let i = 0; i < 9; i++)
      c.limb(0x8a7a50, [-1.5 + i * 0.375, 0.75, 0.02], [-1.5 + i * 0.375, -0.72, 0.1], 0.012, 0.012, {
        plain: true,
        sides: 5,
      })
    for (let i = 0; i < 5; i++)
      c.limb(
        0x8a7a50,
        [-1.55, 0.7 - i * 0.34, 0.03 + i * 0.016],
        [1.55, 0.7 - i * 0.34, 0.03 + i * 0.016],
        0.012,
        0.012,
        { plain: true, sides: 5 },
      )
    for (const x of [-1.55, 1.55]) c.box(iron, x, 0.72, 0, 0.1, 0.1, 0.08, steel)
  })
  // Ceiling gear in the hold: a hoist rail, ducts and lamps.
  c.box(grimy(iron), 0, f + 2.9, 3.6, 0.16, 0.16, 6, steel)
  c.box(hazard, 0, f + 2.78, 3, 0.34, 0.14, 0.4, { ...steel, bevel: 0.03 })
  c.limb(dark, [0, f + 2.7, 3], [0, f + 2.45, 3], 0.012, 0.012, steel).ring(
    0x8d929a,
    0,
    f + 2.4,
    3,
    0.05,
    0.014,
    steel,
  )
  for (const z of [1.7, 3.6, 5.5])
    for (const s of [-1, 1]) {
      c.box(0x2c3036, s * 1.25, f + 2.9, z, 1.1, 0.1, 0.34, { ...steel, bevel: 0.03 })
      c.box(0xffc98a, s * 1.25, f + 2.84, z, 0.95, 0.03, 0.1, { glow: 2, bevel: 0.01 })
    }
  // ---- Workshop ----
  const fz = q.front.z
  move(c, [0, -3.4], [0, fz + 0.1], 0, () => starTable(c, r))
  move(c, [-3.08, 1.2], [-2.64, fz], 0, () => weaponBench(c, r))
  move(c, [3.2, -1.2], [2.74, fz], 0, () => commsBank(c, r))
  c.at(0, f + 1.62, fz - 2.1, 0, 0, 0, () => {
    // Wide navigation board between the two corners.
    c.box(0x26292e, 0, 0, 0, 2.7, 1, 0.16, { ...plate, bevel: 0.05 })
    crt(c, -0.82, 0.08, 0.13, 0.7, 0.5, 'graph', 0xffa33c, 21)
    crt(c, 0.05, 0.1, 0.13, 0.78, 0.56, 'radar', 0x55ff8c, 22)
    crt(c, 0.88, 0.08, 0.13, 0.6, 0.5, 'text', 0x55ff8c, 23)
    for (let i = 0; i < 24; i++)
      c.box([0xff5a47, 0xffc94d, 0x74ff9c, 0x9aa0a8][i % 4], -1.15 + i * 0.1, -0.39, 0.1, 0.05, 0.05, 0.03, {
        glow: i % 4 === 3 ? 0 : 1.3,
        bevel: 0.008,
      })
  })
  c.ring(0xffe0b4, 0, f + crown(2.2) - 0.05, fz + 0.1, 0.7, 0.04, { glow: 1.8, rot: along }).tube(
    0x33383e,
    0,
    f + crown(2.2) - 0.02,
    fz + 0.1,
    1.9,
    0.08,
    1.9,
    { ...steel, sides: 28 },
  )
  // ---- Clone pod and teleporter ----
  move(c, [-3, 4.4], [-5.6, middle + 6.45], 0.75, () => clonePod(c))
  move(c, [-2.55, -4.75], [-5.95, q.deckhouse.z], 0, () => teleFrame(c))
  // ---- Engine bay ----
  const { core } = q
  c.at(core.x, f, core.z, 0, 0, 0, () => {
    c.tube(0x33383e, 0, 0.14, 0, 1.7, 0.28, 1.7, { ...steel, sides: 24, bevel: 0.05 })
      .tube(0x24282d, 0, 1.3, 0, 1.06, 2.2, 1.06, { ...steel, sides: 20 })
      .tube(0x33383e, 0, 2.5, 0, 1.6, 0.34, 1.6, { ...steel, sides: 24, bevel: 0.06 })
    for (let i = 0; i < 6; i++) {
      c.ring(i % 2 ? 0x8d5a30 : 0x565c65, 0, 0.5 + i * 0.33, 0, 0.6, 0.075, {
        metal: 0.8,
        rough: 0.35,
        rot: along,
      })
      if (i < 5) c.ring(0x58b4ff, 0, 0.665 + i * 0.33, 0, 0.545, 0.045, { glow: 2.4, rot: along })
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * tau + 0.3
      c.limb(
        grimy(iron),
        [Math.cos(a) * 0.72, 0.2, Math.sin(a) * 0.72],
        [Math.cos(a) * 0.72, 2.4, Math.sin(a) * 0.72],
        0.045,
        0.045,
        steel,
      )
    }
  })
  for (let i = 0; i < 4; i++) {
    const a = 2.6 + i * 0.75,
      x = Math.cos(a),
      z = Math.sin(a)
    sweep(
      c,
      [
        [core.x + x * 0.6, f + 2.55, core.z + z * 0.6],
        [core.x + x * 1.1, f + 2.72, core.z + z * 1.1],
        [core.x + x * 1.9, f + 2.66, core.z + z * 1.9],
      ],
      [0.08, 0.07],
      [0x7a4426, 0x565c65, 0x5e1f16, 0x3a3e44][i],
      { ...steel, seg: 7 },
    )
  }
  move(c, [2.35, 7.02], [core.x - 0.6, core.z - 0.6], Math.PI / 4, () => shieldRelay(c))
  // ---- Bunks ----
  c.at(8.25, f, q.bunks.z, 0, 0, 0, () => {
    for (const y of [0.34, 1.42]) {
      c.box(0x33383e, 0, y, 0, 0.78, 0.1, 2, { ...steel, bevel: 0.03 })
        .box(grimy(0x7b7566), 0, y + 0.12, 0, 0.7, 0.14, 1.9, { ...soft, bevel: 0.05 })
        .box(y < 1 ? 0x3c5f7d : 0x7a3a24, -0.01, y + 0.17, 0.3, 0.74, 0.12, 1.2, { ...soft, bevel: 0.05 })
        .box(0xb9b3a4, 0, y + 0.24, -0.7, 0.44, 0.12, 0.34, { ...soft, bevel: 0.05 })
      c.box(0xffb060, 0.33, y + 0.72, -0.5, 0.03, 0.05, 0.4, { glow: 1.8, bevel: 0.01 })
    }
    for (const s of [-1, 1]) c.box(iron, -0.36, 1.0, s * 0.98, 0.07, 1.95, 0.07, steel)
    for (let i = 0; i < 3; i++)
      c.limb(0x9aa0a8, [-0.4, 0.55 + i * 0.3, 0.62], [-0.4, 0.55 + i * 0.3, 0.94], 0.016, 0.016, {
        ...steel,
        plain: true,
      })
  })
  wallOf(c, q.bunks, 1.25, 1.5, () => {
    sign(c, 0, 0.05, 0.03, 0.34, 0.46, 0xa08a5c, 0.05)
    c.ball(0x9a3a1c, 0, 0.12, 0.034, 0.2, 0.2, 0.01, soft)
    sign(c, 0.34, -0.1, 0.03, 0.2, 0.16, 0xb0a888, -0.08)
  })
  // ---- Cockpit ----
  const nose = q.cockpit.x
  for (const s of [-1, 1]) move(c, [0, -6.75], [nose + s * 0.64, -10.75], 0, () => pilotSeat(c))
  c.box(0x2e3339, nose, f + 0.3, -11.12, 0.46, 0.6, 0.86, { ...plate, bevel: 0.05 })
  c.at(nose, f + 0.62, -11.15, 0.12, 0, 0, () => {
    for (let i = 0; i < 4; i++)
      c.limb(0x9aa0a8, [-0.15 + i * 0.1, 0, 0.1], [-0.15 + i * 0.1, 0.14, 0.04 - i * 0.02], 0.014, 0.014, {
        ...steel,
        plain: true,
      }).ball([0xff5a47, 0xd8cfbb, 0xd8cfbb, 0xffc94d][i], -0.15 + i * 0.1, 0.16, 0.035 - i * 0.02, 0.05)
    for (let i = 0; i < 12; i++)
      c.box(
        [0xff5a47, 0xffc94d, 0x74ff9c][i % 3],
        -0.15 + (i % 4) * 0.1,
        0.02,
        -0.14 - Math.floor(i / 4) * 0.08,
        0.05,
        0.03,
        0.04,
        { glow: 1.3, bevel: 0.006 },
      )
  })
  c.box(0x2e3339, nose, f + 0.5, -12, 2.2, 0.52, 0.75, { ...plate, bevel: 0.08 })
  c.box(0x1d2024, nose, f + 0.8, -11.9, 2.36, 0.1, 0.62, { ...plate, rot: [0.35, 0, 0] })
  for (const [x, kind, col, n] of [
    [-0.86, 'radar', 0x55ff8c, 31],
    [-0.28, 'text', 0xffa33c, 32],
    [0.3, 'graph', 0x55ff8c, 33],
    [0.88, 'text', 0x55ff8c, 34],
  ] as [number, 'radar' | 'text' | 'graph', number, number][])
    c.at(nose + x * 0.95, f + 0.85, -11.92, -1.1, 0, 0, () => crt(c, 0, 0, 0.03, 0.44, 0.28, kind, col, n))
  for (let i = 0; i < 16; i++)
    c.box(
      [0xff5a47, 0xffc94d, 0x74ff9c, 0x9aa0a8][i % 4],
      nose - 1.1 + i * 0.147,
      f + 0.68,
      -11.61,
      0.06,
      0.05,
      0.03,
      {
        glow: i % 4 === 3 ? 0 : 1.4,
        bevel: 0.008,
      },
    )
  // Switch walls left and right of the seats, and breakers by the door.
  for (const s of [-1, 1]) {
    c.at(nose + s * 1.29, f + 0.72, -10.7, 0, (-s * Math.PI) / 2, 0, () => {
      c.box(0x2e3339, 0, 0, 0, 1.3, 0.4, 0.1, { ...plate, bevel: 0.03 })
      for (let i = 0; i < 24; i++) {
        const k = r()
        c.box(
          k > 0.8 ? 0xffa33c : k > 0.66 ? 0xff4a30 : 0x8d929a,
          -0.55 + (i % 8) * 0.157,
          -0.11 + Math.floor(i / 8) * 0.11,
          0.06,
          0.06,
          0.04,
          0.03,
          { glow: k > 0.66 ? 1.7 : 0, bevel: 0.006 },
        )
      }
    })
    c.at(nose + s * 0.98, f + 1.55, -9.0, 0, -s * 1.25, 0, () => {
      c.box(0x26292e, 0, 0, 0, 0.5, 1, 0.08, { ...plate, bevel: 0.03 })
      for (let i = 0; i < 28; i++) {
        const k = r()
        c.box(
          k > 0.7 ? [0x55ff8c, 0xffa33c, 0xff4a30, 0x7de8ff][i % 4] : 0x555b63,
          -0.18 + (i % 4) * 0.12,
          0.4 - Math.floor(i / 4) * 0.13,
          0.05,
          0.07,
          0.06,
          0.03,
          { glow: k > 0.7 ? 1.6 : 0, bevel: 0.008 },
        )
      }
    })
  }
  return canopyFrame(c)
}
// ---- Cockpit canopy: ribs that taper toward a round front window ----
const axis = f + 1.32
const taper = (z: number) => mix(1.76, 1.12, (-9.9 - z) / 2.9)
// The lower half squares off to fit the flat floor.
const bulge = (a: number) => {
  const s = Math.abs(Math.sin(a)),
    c = Math.max(0, -Math.cos(a))
  return 1 / (s ** 4 + c ** 4 + (c ? 0 : Math.cos(a) ** 2 * (1 + s * s))) ** 0.25
}
const nosed = (z: number, a: number) => {
  const t = Math.min(1, Math.max(0, (Math.abs(Math.PI - a) - 0.85) / 0.45)) // 1 where the glass begins
  return mix(mix(1.78, 1.5, (-9.9 - z) / 2.9) * bulge(a), taper(z) + 0.02, t * t * (3 - 2 * t))
}
function canopyFrame(c: Clay) {
  const at = (a: number, z: number, k = 0): P3 => [
    q.cockpit.x + Math.sin(a) * (taper(z) + k),
    axis + Math.cos(a) * (taper(z) + k),
    z,
  ]
  const ring = (z: number, t: number) => {
    const pts = Array.from({ length: 19 }, (_, i) => at(mix(-1.9, 1.9, i / 18), z, -0.03))
    sweep(c, pts, [t, t], 0x4a4e55, { ...steel, seg: 7, sub: 1 })
  }
  ring(-9.95, 0.1)
  ring(-11.5, 0.05)
  ring(-12.8, 0.085)
  for (const a of [-1.75, -1.17, -0.58, 0, 0.58, 1.17, 1.75])
    c.limb(0x4a4e55, at(a, -9.95, -0.03), at(a, -12.8, -0.03), 0.055, 0.04, steel)
  // Front window: a hub with spokes.
  const { x } = q.cockpit
  c.ring(0x4a4e55, x, axis, -12.86, 0.42, 0.04, steel)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * tau + tau / 16
    c.limb(
      0x4a4e55,
      [x + Math.sin(a) * 0.42, axis + Math.cos(a) * 0.42, -12.86],
      [x + Math.sin(a) * 1.1, axis + Math.cos(a) * 1.1, -12.82],
      0.03,
      0.035,
      steel,
    )
  }
  return c
}
export function falconGlass() {
  const g = new Clay(),
    k = new Skin(),
    n = 24
  for (const z of [-9.95, -12.8])
    for (let i = 0; i <= n; i++) {
      const a = mix(-1.85, 1.85, i / n)
      k.add(q.cockpit.x + Math.sin(a) * taper(z), axis + Math.cos(a) * taper(z), z, 0xffffff, {})
    }
  for (let i = 0; i < n; i++) k.quad(i, n + 1 + i, n + 2 + i, i + 1)
  k.into(g)
  g.tube(0xffffff, q.cockpit.x, axis, -12.84, 2.2, 0.01, 2.2, { rot: along, sides: 28, bevel: 0 })
  return g
}

// ---- Outside ----
const skinTop = (r: number) => 4.12 + 1.3 * (1 - Math.min(1, Math.max(0, r - 1.6) / (q.rim - 1.6))) ** 0.9,
  skinLow = (r: number) => 1.0 - 0.52 * (1 - r / q.rim)
const spin = (a: number, r: number): P2 => [Math.sin(a) * r, middle + Math.cos(a) * r] // 0 looks aft
export const burner = { wide: 1.14, gap: 0.245, r: 9.72, y0: 1.95, y1: 3.72 }
export function falconShell(paint: number) {
  const { body, stripe, trim } = liveries[paint],
    o = new Clay(),
    r = rng(6007),
    worn = (hex: number, k = 1) => tone(hex, k * (0.52 + r() * 0.26))
  const metal: Finish = { metal: 0.25, rough: 0.6 }
  // A curved plate on the upper (+1) or lower (-1) skin.
  const plates = new Skin()
  const sector = (
    r0: number,
    r1: number,
    a0: number,
    a1: number,
    up: number,
    lift: number,
    hue: number,
    fin = metal,
  ) => {
    const skin = up > 0 ? skinTop : skinLow,
      na = Math.max(1, Math.ceil(((a1 - a0) * r1) / 0.55)),
      edge = [0.5, 1, 1, 0.5],
      rim = Math.min(0.03, lift)
    const cols = Array.from({ length: na + 1 }, (_, i) => {
      const a = mix(a0, a1, i / na)
      return [r0, r0 + rim, r1 - rim, r1].map((d, k) => {
        const [x, z] = spin(a, d)
        return plates.add(
          x,
          skin(d) + up * (k === 0 || k === 3 ? -0.03 : lift) * edge[k] * (k === 0 || k === 3 ? 2 : 1),
          z,
          hue,
          fin,
        )
      })
    })
    for (let i = 0; i < na; i++)
      for (let k = 0; k < 3; k++)
        plates.quad(cols[i][k], cols[i][k + 1], cols[i + 1][k + 1], cols[i + 1][k], up < 0)
  }
  const gear = (w: number, d: number, n: number, tall: number) => {
    for (let i = 0; i < n; i++) {
      const a = 0.1 + r() * 0.34,
        b = 0.1 + r() * 0.34,
        h = tall * (0.3 + r()),
        x = (r() - 0.5) * Math.max(0, w - a),
        z = (r() - 0.5) * Math.max(0, d - b),
        k = r()
      if (k < 0.2) o.tube(worn(grey), x, h / 2, z, a * 0.7, h, a * 0.7, { ...steel, sides: 9 })
      else
        o.box(k < 0.5 ? worn(trim, 1.2) : k < 0.92 ? worn(grey) : worn(0x7a4426), x, h / 2, z, a, h, b, {
          ...steel,
          bevel: 0.02,
        })
    }
  }
  const prism = (pts: P2[], low: number, high: number, hue: number, fin: Finish = metal, bevel = 0.05) => {
    const s = new T.Shape(pts.map(([x, z]) => new T.Vector2(x, z))),
      g = new T.ExtrudeGeometry(s, {
        depth: high - low - bevel * 2,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelOffset: -bevel,
        bevelSegments: 2,
      })
    o.mesh(g, hue, 0, high - bevel, 0, 1, 1, 1, { ...fin, rot: along })
    g.dispose()
  }
  // Dark skins under the plates.
  for (const up of [1, -1])
    for (let i = 0; i < 24; i++)
      for (const [a, b] of [
        [0.05, 3],
        [3, 6.5],
        [6.5, 9.9],
      ])
        sector(a, b, (i / 24) * tau, ((i + 1) / 24) * tau, up, 0.001, 0x1b1d21, steel)
  const vents = [-0.78, -0.47, -0.16, 0.16, 0.47, 0.78]
  const pits: P2[] = [
    [2.35, 5.2],
    [-2.05, 6.6],
    [-0.95, 4.4],
    [1.15, 5.6],
  ]
  const spans = [1.9, 3.1, 4.4, 5.7, 7, 8.1, 9.1, q.rim]
  for (const up of [1, -1])
    spans.slice(0, -1).forEach((r0, k) => {
      const r1 = spans[k + 1],
        n = [10, 16, 20, 26, 32, 36, 40][k],
        shift = r() * 0.3
      for (let i = 0; i < n; i++) {
        const a0 = ((i + shift) / n) * tau,
          a1 = ((i + 1 + shift) / n) * tau,
          am = (a0 + a1) / 2,
          rm = (r0 + r1) / 2,
          [x, z] = spin(am, rm),
          turn = Math.atan2(Math.sin(am), Math.cos(am)),
          lot = r()
        if (up > 0 && rm > 5.7 && rm < 8.1 && vents.some((v) => Math.abs(turn - v) < 0.15)) continue
        const pit =
          up > 0
            ? pits.some(
                ([b, d]) =>
                  Math.abs(Math.atan2(Math.sin(am - b), Math.cos(am - b))) * rm < 0.75 &&
                  Math.abs(d - rm) < 0.7,
              )
            : lot < 0.14
        if (pit) {
          o.at(
            x,
            (up > 0 ? skinTop(rm) : skinLow(rm)) - up * 0.02,
            z,
            up > 0 ? 0 : Math.PI,
            up > 0 ? am : -am,
            0,
            () => gear(((rm * tau) / n) * 0.9, (r1 - r0) * 0.92, 12, 0.2),
          )
          continue
        }
        // Two racing stripes run forward from the turret.
        const band = up > 0 && z < middle - 1.5 && Math.abs(Math.abs(x) - 1.55) < 0.62,
          hue = band
            ? worn(stripe, 1.3)
            : lot > 0.93
              ? worn(trim, 1.3)
              : lot > 0.86
                ? worn(0x9a8f7c)
                : worn(body, 1.08)
        const split = lot < 0.4 && r1 - r0 > 1.05 ? [r0, mix(r0, r1, 0.35 + lot), r1] : [r0, r1]
        for (let s = 0; s < split.length - 1; s++)
          sector(
            split[s] + 0.022,
            split[s + 1] - 0.022,
            a0 + 0.022 / r1,
            a1 - 0.022 / r1,
            up,
            0.035 + r() * 0.07,
            hue,
          )
        if (up > 0 && lot > 0.4 && lot < 0.5)
          o.at(x, skinTop(rm) + 0.08, z, 0, am, 0, () => gear(0.7, 0.7, 5, 0.12))
      }
    })
  plates.into(o)
  // Exhaust grilles in a fan over the engines.
  for (const a of vents) {
    const [x, z] = spin(a, 6.9)
    o.at(x, skinTop(6.9) + 0.02, z, 0.1 * Math.cos(a), 0, -0.1 * Math.sin(a), () => {
      o.tube(worn(grey), 0, 0.03, 0, 1.86, 0.16, 1.86, { ...steel, sides: 26, bevel: 0.04 })
        .tube(0x0d0e10, 0, 0.1, 0, 1.56, 0.06, 1.56, { rough: 0.9, sides: 24 })
        .tube(worn(body), 0, 0.13, 0, 0.44, 0.1, 0.44, { ...steel, sides: 14 })
      for (let i = 0; i < 10; i++)
        o.at(0, 0.13, 0, 0, (i / 10) * tau, 0, () =>
          o.box(worn(grey), 0.48, 0, 0, 0.56, 0.02, 0.17, { ...steel, rot: [0.5, 0, 0], bevel: 0.006 }),
        )
    })
  }
  // ---- Rim: a trench full of machinery between two lips ----
  const hidden = (a: number) => {
    const t = Math.atan2(Math.sin(a), Math.cos(a))
    return Math.abs(t) < burner.wide + 0.02
  }
  for (let i = 0; i < 72; i++) {
    const a = ((i + 0.5) / 72) * tau,
      back = hidden(a),
      [x, z] = spin(a, back ? 9.64 : 9.5)
    if (Math.abs(x) < 1.75 && back) continue // the ramp
    if (x > 6 && plan(x, z) < 0.5) continue // the cockpit corridor reaches past the rim here
    o.at(x, 0, z, 0, a, 0, () => {
      o.box(back ? 0x0c0e12 : 0x383d45, 0, 2.55, 0, 0.9, 3.1, back ? 0.05 : 0.2, steel)
      if (back) return
      for (let k = 0; k < 7; k++) {
        const w = 0.2 + r() * 0.6,
          h = 0.14 + r() * 0.5,
          d = 0.1 + r() * 0.34,
          lot = r()
        o.box(
          lot < 0.3 ? worn(trim, 1.4) : lot < 0.75 ? worn(grey, 1.7) : worn(body),
          (r() - 0.5) * 0.5,
          1.35 + r() * 2.4,
          0.14 + d / 2,
          w,
          h,
          d,
          { ...steel, bevel: 0.025 },
        )
      }
      if (i % 3 === 0) o.tube(worn(0x7a4426), 0.1, 2.5, 0.34, 0.1, 2.6, 0.1, { ...steel, sides: 7 })
      if (i % 2)
        o.box(i % 7 ? 0xffd38a : 0x8fe8ff, 0, 2.9 - (i % 3) * 0.4, 0.5, 0.24, 0.06, 0.04, {
          glow: 1.8,
          bevel: 0.008,
        })
    })
  }
  for (const y of [1.75, 2.5, 3.3])
    for (let i = 0; i < 60; i++) {
      const a0 = (i / 60) * tau
      if (hidden(a0) || hidden(a0 + tau / 60)) continue
      const [ax, az] = spin(a0, 9.72),
        [bx, bz] = spin(a0 + tau / 60, 9.72)
      if (ax > 6 && Math.min(plan(ax, az), plan(bx, bz)) < 0.3) continue
      o.limb(y === 2.5 ? 0x6e4023 : 0x565c65, [ax, y, az], [bx, y, bz], 0.05, 0.05, {
        ...steel,
        sides: 6,
        plain: true,
      })
    }
  // ---- Engine strip: a dark slot with vanes. The light itself is a separate mesh ----
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 15; i++) {
      const [x, z] = spin(s * mix(burner.gap, burner.wide, i / 15), 9.84)
      o.at(x, 2.83, z, 0, s * mix(burner.gap, burner.wide, i / 15), 0, () =>
        o.box(0x23272d, 0, 0, 0, i % 5 ? 0.05 : 0.16, 1.84, 0.34, { ...steel, bevel: 0.015 }),
      )
    }
    for (const [y, h] of [
      [1.72, 0.46],
      [3.9, 0.34],
    ])
      for (let i = 0; i < 12; i++) {
        const a = s * mix(burner.gap, burner.wide, (i + 0.5) / 12),
          [x, z] = spin(a, 9.8)
        o.at(x, y, z, 0, a, 0, () =>
          o.box(worn(i % 4 ? body : grey), 0, 0, 0, 0.82, h, 0.44, { ...plate, bevel: 0.05 }),
        )
      }
    // Frame of the ramp.
    o.box(worn(grey), s * 2.0, 2.55, 7.2, 0.64, 3.1, 0.6, { ...steel, bevel: 0.05 })
    o.at(s * 1.86, 2.6, 7.58, 0, 0, Math.PI / 2, () => tape(o, 0, 0, 0, 2.6, 0.2, 0.05))
    o.box(0xffc94d, s * 1.86, 4, 7.58, 0.24, 0.1, 0.05, { glow: 1.8, bevel: 0.01 })
  }
  // The closed ramp stands taller than the rim, so it slides into a hood on the roof.
  o.box(worn(body), 0, 4.16, 7.2, 3.5, 0.44, 0.44, { ...plate, bevel: 0.06 })
  o.at(0, 4.16, 7.44, 0, 0, 0, () => stencil(o, 'GK-6', 0, 0, 0, 0.28, tone(trim, 0.9)))
  for (const s of [-1, 1]) {
    prism(
      [
        [s * 1.72, 7.75],
        [s * 2.05, 7.75],
        [s * 2.05, 5.4],
        [s * 1.72, 5.4],
      ],
      4.1,
      5.1,
      worn(stripe, 1.25),
    )
    o.box(0xffc94d, s * 1.88, 4.9, 7.78, 0.2, 0.1, 0.05, { glow: 1.8, bevel: 0.01 })
  }
  for (let i = 0; i < 4; i++)
    o.box(worn(i % 2 ? grey : body), 0, 5.12 - i * 0.09, 7.1 - i * 0.56, 3.5, 0.3, 0.53, {
      ...plate,
      bevel: 0.05,
      rot: [0.16, 0, 0],
    })
  // ---- Mandibles ----
  for (const s of [-1, 1]) {
    // Inner and outer edge of the prong at a given z.
    const inner = (z: number) => mix(1.2, 1.5, (-10.6 - z) / 5.4),
      outer = (z: number) => mix(5.1, 2.9, Math.max(0, (-10.6 - z) / 5.4) ** 1.15),
      high = (z: number) => mix(3.9, 3.15, (-10.6 - z) / 5.4)
    const quad = (za: number, zb: number, u0: number, u1: number, g: number): P2[] => {
      const p = (z: number, u: number): P2 => {
        const x = mix(inner(z), outer(z), u)
        return [s * x, Math.min(z, middle - Math.sqrt(9.6 ** 2 - x * x))]
      }
      return [p(za - g, u0 + g / 3), p(za - g, u1 - g / 3), p(zb + g, u1 - g / 3), p(zb + g, u0 + g / 3)]
    }
    for (let i = 0; i < 5; i++) {
      const za = -10.2 - i * 1.16,
        zb = za - 1.16
      prism(quad(za, zb, 0.06, 0.93, 0), 1.5, high(zb) - 0.1, 0x383d45, steel)
      for (const [a, b] of i % 2
        ? [
            [0, 0.44],
            [0.44, 1],
          ]
        : [
            [0, 0.62],
            [0.62, 1],
          ]) {
        const hue = a && i < 4 ? worn(stripe, 1.25) : r() < 0.16 ? worn(trim, 1.3) : worn(body, 1.08)
        prism(quad(za, zb, a, b, 0.02), high(zb) - 0.16, high(zb) + r() * 0.07 + 0.02, hue)
        prism(quad(za, zb, a, b, 0.02), 1.34 - r() * 0.06, 1.56, worn(body))
      }
      // Machinery in the trench along both sides.
      for (const side of [0, 1]) {
        const [ax, az] = quad(za, zb, 0.05, 0.95, 0)[side ? 1 : 0],
          [bx, bz] = quad(za, zb, 0.05, 0.95, 0)[side ? 2 : 3],
          turn = Math.atan2(bx - ax, bz - az),
          long = Math.hypot(bx - ax, bz - az)
        for (let k = 0; k < 7; k++) {
          const t = (k + 0.5) / 7
          o.at(mix(ax, bx, t), mix(1.75, high(zb) - 0.4, r()), mix(az, bz, t), 0, turn, 0, () =>
            o.box(
              r() < 0.3 ? worn(trim, 1.4) : worn(grey, 1.7),
              0,
              0,
              0,
              0.2 + r() * 0.3,
              0.16 + r() * 0.4,
              (long / 7) * (0.6 + r() * 0.6),
              { ...steel, bevel: 0.02 },
            ),
          )
        }
      }
    }
    const tip = -16
    o.at(s * 2.2, 2.35, tip, 0, 0, 0, () => {
      o.box(worn(grey), 0, 0, 0.02, 1.25, 1.35, 0.3, { ...steel, bevel: 0.1 })
      o.tube(0x24272b, s * 0.05, 0.2, -0.16, 0.62, 0.16, 0.62, { ...steel, rot: along, sides: 20 }).tube(
        0xffe9c4,
        s * 0.05,
        0.2,
        -0.24,
        0.46,
        0.06,
        0.46,
        { glow: 2.2, rot: along, sides: 18 },
      )
      for (let i = 0; i < 4; i++) o.box(soot, 0, -0.3 - i * 0.08, -0.14, 0.8, 0.04, 0.03, { bevel: 0 })
      o.tube(dark, -s * 0.5, 0.25, -0.5, 0.13, 1.1, 0.13, { ...steel, rot: along })
    })
    o.box(s < 0 ? 0xff3a22 : 0x46ff7c, s * 3.15, 3.1, -15.5, 0.1, 0.1, 0.34, { glow: 2.4 })
  }
  // Freight claw between the prongs.
  o.box(worn(grey), 0, 2.5, -12.5, 2.3, 1.7, 1.1, { ...steel, bevel: 0.15 })
  o.at(0, 2.5, -13.08, -Math.PI / 2, 0, 0, () => gear(2, 1.5, 22, 0.24))
  for (const s of [-1, 1]) o.box(0xffd38a, s * 0.8, 3.1, -13.1, 0.3, 0.1, 0.06, { glow: 2 })
  // ---- Cockpit tube on the right flank ----
  const nose = q.cockpit.x
  const around = (
    z: number,
    z1: number,
    a0: number,
    a1: number,
    lift: number,
    hue: number,
    size = (_: number, a: number) => 1.78 * bulge(a),
  ) => {
    const k = new Skin(),
      n = 4
    for (const [u, e] of [
      [z, -0.06],
      [z - 0.02, lift],
      [z1 + 0.02, lift],
      [z1, -0.06],
    ])
      for (let i = 0; i <= n + 2; i++) {
        const a = i < 1 ? a0 : i > n ? a1 : mix(a0 + 0.02, a1 - 0.02, (i - 1) / (n - 1)),
          d = size(u, a) + (i === 0 || i === n + 2 ? -0.06 : e)
        k.add(nose + Math.sin(a) * d, axis + Math.cos(a) * d, u, hue, metal)
      }
    const w = n + 3
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < w - 1; i++) k.quad(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i)
    k.into(o)
  }
  // Dark backing that shows between the plates. It stays open at both ends for the corridor.
  for (let i = 0; i < 12; i++)
    around(-6.3, -9.9, (i / 12) * tau - 0.01, ((i + 1) / 12) * tau + 0.01, 0.004, 0x1d2024)
  for (const [za, zb] of [
    [-3.75, -6.3],
    [-6.35, -8.1],
    [-8.15, -9.85],
  ])
    for (let i = 0; i < 12; i++) {
      const lot = r()
      // The first stretch is an elbow: its inner side is open to the corridor.
      if (za > -4 ? i > 6 && i < 11 : lot < 0.1) continue
      around(
        za,
        zb,
        (i / 12) * tau + 0.01,
        ((i + 1) / 12) * tau - 0.01,
        0.03 + lot * 0.05,
        i === 0 || i === 11 ? worn(stripe, 1.3) : lot > 0.9 ? worn(trim, 1.3) : worn(body, 1.08),
        // Clears the ceiling of the bend.
        za > -4 ? (_, b) => (1.78 + 0.14 * Math.max(0, Math.cos(b))) * bulge(b) : undefined,
      )
    }
  for (const z of [-8.12, -9.92]) o.ring(worn(grey), nose, axis, z, 1.84, 0.075, steel)
  // Lower half of the nose is plated.
  for (const [za, zb] of [
    [-9.95, -11.4],
    [-11.42, -12.85],
  ])
    for (let i = 0; i < 6; i++)
      around(
        za,
        zb,
        mix(1.82, tau - 1.82, i / 6) + 0.01,
        mix(1.82, tau - 1.82, (i + 1) / 6) - 0.01,
        0.03 + r() * 0.03,
        worn(body, 1.08),
        nosed,
      )
  o.ring(worn(grey), nose, axis, -12.84, 1.14, 0.07, steel)
  const elbow = new Skin(),
    hub = elbow.add(nose, axis, -3.7, worn(body), metal)
  for (let i = 0; i <= 12; i++) {
    const a = mix(-0.1, Math.PI + 0.2, i / 12),
      d = 1.84 * bulge(a),
      n = elbow.add(nose + Math.sin(a) * d, axis + Math.cos(a) * d, -3.76, worn(body), metal)
    if (i) elbow.i.push(hub, n, n - 1)
  }
  elbow.into(o)
  // Front plate below the window.
  const chin = new Skin(),
    row = (z: number, d: (a: number) => number) =>
      Array.from({ length: 17 }, (_, i) => {
        const a = mix(1.7, tau - 1.7, i / 16)
        return chin.add(nose + Math.sin(a) * d(a), axis + Math.cos(a) * d(a), z, worn(body), metal)
      }),
    rows = [
      row(-12.85, (a) => nosed(-12.85, a) + 0.02),
      row(-12.94, (a) => Math.max(1.13, nosed(-12.85, a) - 0.1)),
      row(-12.94, () => 1.05),
    ]
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 16; i++) chin.quad(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i])
  chin.into(o)
  for (const s of [-1, 1])
    o.box(0xffe9c4, nose + s * 0.95, axis - 1.02, -12.97, 0.26, 0.14, 0.06, { glow: 2, bevel: 0.02 })
  // ---- Roof fittings ----
  for (const up of [1, -1]) {
    const y = up > 0 ? skinTop(0) : skinLow(0)
    o.tube(worn(grey), 0, y + up * 0.1, middle, 3.3, 0.4, 3.3, { ...steel, sides: 32, bevel: 0.1 }).tube(
      worn(body),
      0,
      y + up * 0.22,
      middle,
      2.6,
      0.34,
      2.6,
      { ...plate, sides: 28, bevel: 0.08 },
    )
  }
  const [dx, dz] = spin(Math.PI + 0.72, 7)
  const dy = skinTop(7)
  o.at(dx, dy, dz, 0, 0, 0, () => {
    o.tube(worn(grey), 0, 0.14, 0, 1.3, 0.3, 1.3, { ...steel, sides: 20 }).limb(
      worn(grey),
      [0, 0.2, 0],
      [0, 0.85, 0],
      0.17,
      0.13,
      steel,
    )
    for (const s of [-1, 1]) o.box(worn(trim, 1.3), s * 0.3, 0.72, 0, 0.1, 0.62, 0.5, steel)
    o.at(0, 1.05, 0, -0.95, 0.5, 0, () => {
      const bowl = [
        [0.02, 0],
        [0.5, 0.06],
        [1.0, 0.25],
        [1.35, 0.52],
        [1.42, 0.5],
        [1.05, 0.17],
        [0.5, -0.05],
        [0.02, -0.12],
      ].map(([a, b]) => new T.Vector2(a, b))
      const g = new T.LatheGeometry(bowl.reverse(), 32)
      o.mesh(g, worn(body, 1.15), 0, 0, 0, 1, 1, 1, { ...metal, rough: 0.5 })
      g.dispose()
      o.limb(worn(grey), [0, 0.05, 0], [0, 0.95, 0], 0.045, 0.03, steel).ball(
        worn(stripe, 1.3),
        0,
        0.98,
        0,
        0.2,
        0.2,
        0.2,
        plate,
      )
      for (let i = 0; i < 3; i++)
        o.limb(
          worn(grey),
          [Math.cos(i * 2.094) * 1.1, 0.34, Math.sin(i * 2.094) * 1.1],
          [0, 0.9, 0],
          0.02,
          0.02,
          { ...steel, plain: true },
        )
    })
  })
  // Side airlocks.
  for (const s of [-1, 1])
    o.at(s * 9.7, 2.6, middle, 0, (s * Math.PI) / 2, 0, () => {
      o.tube(worn(grey), 0, 0, 0, 2.7, 0.9, 2.7, { ...steel, rot: along, sides: 28, bevel: 0.1 })
        .tube(worn(body), 0, 0, 0.3, 2.2, 0.5, 2.2, { ...plate, rot: along, sides: 26, bevel: 0.07 })
        .ring(worn(stripe, 1.3), 0, 0, 0.56, 0.8, 0.05, plate)
        .box(0x1b1d21, 0, 0, 0.56, 1, 0.1, 0.05, steel)
      for (const a of [0.8, 2.3, 3.9, 5.5])
        o.box(0xffd38a, Math.cos(a) * 1.22, Math.sin(a) * 1.22, 0.47, 0.12, 0.12, 0.04, { glow: 1.8 })
    })
  // ---- Landing legs ----
  for (const [x, z] of [
    [-6.2, 2.6],
    [6.2, 2.6],
    [-5.2, -8.2],
    [4.4, -8.8],
    [0, -14.2],
  ]) {
    const top = z < -14 ? 1.9 : 1.1
    o.box(worn(grey), x, 0.95, z, 1.5, 0.3, 1.7, { ...steel, bevel: 0.08 })
      .limb(0x9aa0a8, [x, top, z], [x, 0.14, z], 0.17, 0.15, steel)
      .limb(worn(grey), [x - 0.5, top - 0.1, z], [x - 0.1, 0.3, z], 0.07, 0.07, steel)
      .limb(worn(grey), [x + 0.5, top - 0.1, z], [x + 0.1, 0.3, z], 0.07, 0.07, steel)
      .tube(worn(trim, 1.2), x, 0.08, z, 1.2, 0.16, 1.2, { ...steel, sides: 18, bevel: 0.05 })
  }
  cable(
    o,
    [
      [-4.2, skinTop(5) + 0.1, 0.4],
      [-3.4, skinTop(4) + 0.16, 1.1],
      [-2.3, skinTop(4.2) + 0.1, 1.5],
    ],
    0.05,
    0x5e1f16,
  )
  o.box(amber, 0, skinTop(9.2) + 0.1, middle + 9.1, 0.4, 0.08, 0.12, { glow: 1.8 })
  return o.build()
}
// The blue strip and its exhaust. Both share the thrust uniforms of the classic engines.
export function falconBurners(uniforms: { power: T.IUniform<number>; time: T.IUniform<number> }) {
  const arc = (r: number, from: number, to: number, n: number, y0: number, y1: number) => {
    const p: number[] = [],
      uv: number[] = [],
      index: number[] = []
    for (let i = 0; i <= n; i++) {
      const a = mix(from, to, i / n),
        [x, z] = spin(a, r)
      p.push(x, y0, z, x, y1, z)
      uv.push((a * r) / 1, 0, (a * r) / 1, 1)
      if (i < n) index.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(p.length), 3))
    g.setIndex(index)
    return g
  }
  const strip = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader:
      'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform float power, time;
      void main(){ float h = v.y * 2. - 1., core = exp(-h * h * 5.), cell = .78 + .22 * smoothstep(.1, .3, abs(fract(v.x * 2.4) - .5)),
      hum = .94 + .06 * sin(time * 9. + v.x * 1.7), p = .16 + power * 1.5;
      vec3 c = mix(vec3(.03, .2, .9), vec3(.5, .86, 1.), core * min(1., .25 + power)); gl_FragColor = vec4(c * (core * 1.6 + .22) * cell * hum * p, 1.); }`,
  })
  // Exhaust: copies of the strip stacked aft, each one fainter. The normal carries the slice number.
  const plume = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: `varying vec2 v; varying float k; uniform float power; void main(){ v = uv; k = normal.z; vec3 p = position;
      p.y = mix(p.y, 2.83, k * .55); p.z += k * (.5 + power * 4.2); p.x *= 1. - k * .1; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying vec2 v; varying float k; uniform float power, time;
      void main(){ float h = v.y * 2. - 1., f = pow(1. - k, 2.4) * exp(-h * h * 3.4) * (1. - h * h), w = .85 + .15 * sin(k * 22. - time * 40. + v.x * 1.3);
      gl_FragColor = vec4(mix(vec3(.06, .3, 1.), vec3(.55, .88, 1.), f) * f * w * power * .3, 1.); }`,
  })
  const { wide, gap, r, y0, y1 } = burner,
    out: T.Mesh[] = []
  for (const s of [-1, 1]) {
    out.push(new T.Mesh(arc(r, s * gap, s * wide, 24, y0, y1), strip))
    const slices = Array.from({ length: 16 }, (_, i) => {
      const slice = arc(r + 0.05, s * gap, s * wide, 20, y0, y1),
        n = slice.getAttribute('normal')
      for (let j = 0; j < n.count; j++) n.setZ(j, (i + 0.5) / 16)
      return slice
    })
    const m = new T.Mesh(mergeGeometries(slices), plume)
    m.frustumCulled = false
    m.renderOrder = 4
    out.push(m)
  }
  return { meshes: out, strip }
}
