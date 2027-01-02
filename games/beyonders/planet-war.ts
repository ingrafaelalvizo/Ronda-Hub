// What the war left behind: trenches, sandbags, tank traps, dead hulls, shelters and field lights.
// Only the client builds this. Nothing here blocks anyone: it is low, thin, overhead, or wrapped around a trunk or rock
// that is solid already.
import { rng } from '../common/net'
import { planets, type HullId, type PlanetId, type V3 } from './data'
import { flora, type Ground, type Work } from './ground'
import { colors, flag, type Kit } from './ground-kit'
import { zones, type Front } from './planet-zones'

export type WarKit = Kit & {
  // A dead ship, nose down.
  hull(
    id: HullId,
    x: number,
    y: number,
    z: number,
    pitch: number,
    yaw: number,
    roll: number,
    size: number,
  ): void
}
type Rand = () => number
const cloth: Record<PlanetId, { bag: number; tarp: number[]; stone: number; wood: number }> = {
  solace: { bag: 0x8a7d5f, tarp: [0x6b7358, 0x7d6c50, 0x59646b], stone: 0xa59c8a, wood: 0x4f3d2c },
  kharat: { bag: 0xa98a5f, tarp: [0x9a7a52, 0x7d4f38, 0x6f6a58], stone: 0xa8764c, wood: 0x5f4630 },
  veyra: { bag: 0x5f6348, tarp: [0x3f4f38, 0x5a4f38, 0x4a5a55], stone: 0x5a6055, wood: 0x3f3122 },
  nerith: { bag: 0x6f705f, tarp: [0x4a5f6b, 0x6b6450, 0x3f4f58], stone: 0x5f686a, wood: 0x4a4034 },
  morrow: { bag: 0x5a5250, tarp: [0x4f3a34, 0x3a3a40, 0x5f4a3a], stone: 0x3f3b40, wood: 0x2a2422 },
  hyoth: { bag: 0x8a949c, tarp: [0x7d5a3a, 0x5a6b7a, 0x8a8f94], stone: 0x7f8f9c, wood: 0x4a4038 },
}
const metal = { metal: 0.6, rough: 0.55 }

// A curved wall of sacks, low enough to step over.
function sandbags(k: Kit, x: number, z: number, yaw: number, n: number, color: number, r: Rand) {
  k.at(x, 0, z, yaw, () => {
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < n - row; i++) {
        const t = i - (n - 1 - row) / 2,
          bx = t * 0.74,
          bz = t * t * 0.045
        k.box(color, bx, k.ground(bx, bz) + 0.1 + row * 0.21, bz, 0.72, 0.24, 0.4, {
          rough: 1,
          bevel: 0.1,
          rot: [0, -t * 0.09 + (r() - 0.5) * 0.2, (r() - 0.5) * 0.12],
        })
      }
  })
}
function trap(k: Kit, x: number, z: number, r: Rand) {
  k.tilt(x, k.ground(x, z) + 0.3, z, r(), r() * 3, r(), () => {
    k.box(0x3a3230, 0, 0, 0, 1.25, 0.11, 0.11, metal)
      .box(0x3a3230, 0, 0, 0, 0.11, 1.25, 0.11, metal)
      .box(0x3a3230, 0, 0, 0, 0.11, 0.11, 1.25, metal)
  })
}
function wire(k: Kit, x: number, z: number, yaw: number, len: number) {
  k.at(x, 0, z, yaw, () => {
    const turns = Math.round(len * 1.7),
      pts: V3[] = []
    for (let i = 0; i <= turns * 5; i++) {
      const a = (i / 5) * 6.283,
        px = (i / (turns * 5) - 0.5) * len,
        pz = Math.cos(a) * 0.26
      pts.push([px, k.ground(px, pz) + 0.25 + Math.sin(a) * 0.25, pz])
    }
    k.fine(() => void k.curve(0x3a3433, pts, [0.014, 0.014], { metal: 0.7, rough: 0.5, seg: 3 }))
    for (const q of [-0.5, 0, 0.5])
      k.box(0x3a2f26, q * len, k.ground(q * len, 0) + 0.34, 0, 0.07, 0.8, 0.07, {
        rough: 0.9,
        rot: [0.1, 0, q * 0.3],
      })
  })
}
// Boards along the bottom of a shallow trench with a lip of earth and planks.
function trench(k: Kit, x: number, z: number, yaw: number, n: number, c: (typeof cloth)[PlanetId], r: Rand) {
  k.at(x, 0, z, yaw, () => {
    for (let i = 0; i < n; i++) {
      const bx = (i - (n - 1) / 2) * 1.5,
        bend = Math.sin(i * 0.7) * 0.9,
        y = k.ground(bx, bend)
      k.box(c.wood, bx, y + 0.05, bend, 1.36, 0.07, 1.1, {
        rough: 0.95,
        rot: [0, r() * 0.14, (r() - 0.5) * 0.06],
      })
      for (const q of [-1, 1]) {
        const z2 = bend + q * 1.15
        k.box(c.wood, bx, k.ground(bx, z2) + 0.16, z2, 1.5, 0.34, 0.06, {
          rough: 0.95,
          rot: [q * 0.24, 0, 0],
        })
        if (i % 2)
          k.box(c.bag, bx + r() * 0.4, k.ground(bx, z2 + q * 0.3) + 0.24, z2 + q * 0.3, 0.72, 0.26, 0.42, {
            rough: 1,
            bevel: 0.1,
            rot: [0, r() * 0.5, 0],
          })
      }
    }
  })
}
function rubble(k: Kit, x: number, z: number, n: number, c: number, r: Rand) {
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28,
      d = r() * r() * 2.6,
      s = 0.16 + r() * 0.44,
      px = x + Math.sin(a) * d,
      pz = z + Math.cos(a) * d
    if (i % 3)
      k.gem(c, px, k.ground(px, pz) + s * 0.2, pz, s * 1.5, s * 0.8, s * 1.2, {
        rough: 0.95,
        rot: [r(), r() * 3, r()],
      })
    else
      k.box(c, px, k.ground(px, pz) + s * 0.22, pz, s * 1.7, s * 0.6, s, {
        rough: 0.92,
        rot: [r() * 0.5, r() * 3, r() * 0.4],
      })
  }
}
// Skeleton of a transport. People walk between its ribs, the plates hang overhead.
function carcass(k: Kit, x: number, z: number, yaw: number, size: number, r: Rand) {
  k.at(x, k.ground(x, z), z, yaw, () => {
    const n = 7
    for (let i = 0; i < n; i++) {
      const pz = (i - (n - 1) / 2) * 3.1 * size,
        big = Math.sin(((i + 1.4) / (n + 1.6)) * Math.PI),
        w = (2.6 + big * 2.7) * size,
        h = (3.2 + big * 3.4) * size
      for (const q of [-1, 1]) {
        const y = k.ground(q * w, pz),
          cut = 0.55 + r() * 0.5 // broken off somewhere on the way up
        const rib = (t: number): V3 => {
          const a = t * 1.5
          return [
            q * Math.cos(a) * w * (1 + 0.12 * Math.sin(a * 2)),
            y - 0.5 + Math.sin(a) * (h + 0.5 - y),
            pz + t * 0.8,
          ]
        }
        k.curve(
          0x2f2c2c,
          [0, 0.25, 0.5, 0.75, 1].map((t) => rib(t * cut)),
          [0.3 * size, 0.22 * size, 0.13 * size],
          { ...metal, seg: 6 },
        )
        // Skin that is still in place, well above head height.
        if (r() < 0.72 && i < n - 1) {
          const a = rib(Math.min(cut, 0.5)),
            b = rib(Math.min(cut, 0.86)),
            up = Math.atan2(b[1] - a[1], q * (a[0] - b[0]))
          if (a[1] > 2.3)
            k.box(
              i % 2 ? 0x6b6a66 : 0x4f5054,
              (a[0] + b[0]) / 2,
              (a[1] + b[1]) / 2,
              pz + 1.9 * size,
              Math.hypot(a[0] - b[0], a[1] - b[1]),
              0.12,
              3 * size,
              {
                metal: 0.5,
                rough: 0.7,
                bevel: 0.03,
                rot: [0, 0, -q * up + (r() - 0.5) * 0.1],
              },
            )
        }
      }
    }
    // Spine, half sunk, and plates that fell off.
    for (let i = 0; i < 6; i++) {
      const pz = (i - 2.5) * 3.3 * size
      k.box(0x262425, (r() - 0.5) * 0.4, k.ground(0, pz) + 0.1, pz, 0.9 * size, 0.5, 3.1 * size, {
        ...metal,
        rot: [(r() - 0.5) * 0.1, (r() - 0.5) * 0.2, (r() - 0.5) * 0.2],
      })
    }
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.28,
        d = (6 + r() * 7) * size,
        px = Math.sin(a) * d,
        pz = Math.cos(a) * d
      k.box(
        i % 2 ? 0x5a5a5a : 0x3f4145,
        px,
        k.ground(px, pz) + 0.12,
        pz,
        1 + r() * 2.2,
        0.1,
        0.8 + r() * 1.5,
        {
          metal: 0.5,
          rough: 0.7,
          rot: [(r() - 0.5) * 0.3, r() * 3, (r() - 0.5) * 0.3],
        },
      )
    }
    k.lamp(0, 1.6, 0, 0xff7a30, 1.5)
  })
}
// Four thin poles and a cloth overhead. Beds, a cooker and a lamp below it.
function shelter(k: Kit, x: number, z: number, yaw: number, c: (typeof cloth)[PlanetId], r: Rand) {
  k.at(x, 0, z, yaw, () => {
    const y = k.ground(0, 0),
      w = 3 + r() * 1.2,
      d = 2.6 + r(),
      tarp = c.tarp[Math.floor(r() * 3)]
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        k.tube(c.wood, (a * w) / 2, y + (b > 0 ? 1.1 : 1.45), (b * d) / 2, 0.07, b > 0 ? 2.5 : 3.2, 0.07, {
          rough: 0.9,
          sides: 5,
        })
    k.box(tarp, 0, y + 2.68, 0, w + 0.7, 0.05, d + 0.7, { rough: 1, bevel: 0.02, rot: [0.25, 0, 0.03] })
      .box(tarp, -w / 2 - 0.2, y + 2.2, 0.1, 0.05, 0.95, d * 0.8, { rough: 1, rot: [0, 0, -0.16] })
      .box(c.bag, -w * 0.22, y + 0.12, 0.2, 0.8, 0.16, 1.9, { rough: 1, bevel: 0.06 })
      .box(0x6b5040, -w * 0.22, y + 0.24, -0.5, 0.6, 0.14, 0.4, { rough: 1, bevel: 0.06 })
    k.fine(() => {
      k.box(0x4f5a4a, w * 0.28, y + 0.22, 0.5, 0.8, 0.42, 0.5, { rough: 0.7 })
        .tube(0x24262a, w * 0.25, y + 0.15, -0.5, 0.4, 0.3, 0.4, { metal: 0.5, rough: 0.5 })
        .tube(0xff8a3a, w * 0.25, y + 0.31, -0.5, 0.28, 0.03, 0.28, { glow: 3 })
        .tube(colors.warm, 0, y + 2.25, -d * 0.3, 0.13, 0.24, 0.13, { glow: 3.2, sides: 7 })
    })
    k.lamp(0, y + 2, -d * 0.3, colors.warm, 0.8)
  })
}
function floodlight(k: Kit, x: number, z: number, yaw: number, color: number) {
  k.at(x, k.ground(x, z), z, yaw, () => {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094
      k.limb(colors.dark, [Math.sin(a) * 0.7, -0.1, Math.cos(a) * 0.7], [0, 1.6, 0], 0.03, 0.03, metal)
    }
    k.limb(colors.dark, [0, 1.4, 0], [0, 4.4, 0], 0.05, 0.04, metal)
    k.tilt(0, 4.4, 0, 0.42, 0, 0, () => {
      k.box(colors.dark, 0, 0, 0, 1.3, 0.5, 0.2, metal)
      for (const q of [-1, 1]) k.box(color, q * 0.32, 0, -0.11, 0.5, 0.36, 0.04, { glow: 6 })
    })
    k.lamp(0, 3.6, -1, color, 2)
  })
}
function stakes(k: Kit, x: number, z: number, r: Rand, c: number) {
  for (let i = 0; i < 3; i++) {
    const px = x + (r() - 0.5) * 2.4,
      pz = z + (r() - 0.5) * 2.4,
      y = k.ground(px, pz),
      h = 1.2 + r() * 1.9
    k.limb(c, [px, y - 0.3, pz], [px + (r() - 0.5) * 0.8, y + h, pz + (r() - 0.5) * 0.8], 0.07, 0.02, {
      rough: 1,
    })
  }
}
const wrecks: HullId[] = ['talon', 'stiletto', 'raider', 'talon', 'stiletto']
// Rocks and trunks that can hold a crashed fighter, nearest to the middle first.
function anchors(g: Ground, x: number, z: number, reach: number, least = 0) {
  return g.plants
    .filter((p) => {
      const r = flora[p.kind].r * p.s,
        d = Math.hypot(p.x - x, p.z - z)
      return r > 0.33 && r < 2.4 && p.kind !== 'shard' && d < reach && d > least
    })
    .sort((a, b) => flora[b.kind].r * b.s - flora[a.kind].r * a.s)
}
function crash(
  k: WarKit,
  f: { x: number; z: number },
  p: { x: number; y: number; z: number; kind: string },
  r: Rand,
) {
  const id = wrecks[Math.floor(r() * wrecks.length)]
  k.hull(
    id,
    p.x - f.x,
    p.y - k.y + (id === 'raider' ? 3.4 : 3),
    p.z - f.z,
    0.95 + r() * 0.35,
    r() * 6.28,
    (r() - 0.5) * 0.9,
    1,
  )
}
function field(g: Ground, f: Front, i: number): Work[] {
  const c = cloth[g.id],
    t = g.towns.reduce((a, b) =>
      Math.hypot(a.x - f.x, a.z - f.z) < Math.hypot(b.x - f.x, b.z - f.z) ? a : b,
    ),
    clear = (x: number, z: number, r: number) => {
      const wx = f.x + x,
        wz = f.z + z,
        y = g.height(wx, wz)
      return !g.blocked(wx, wz, y - 1, y + 3, r) && (g.water === null || y > g.water + 0.3)
    }
  const base = { group: t.id, x: f.x, y: g.height(f.x, f.z), z: f.z, yaw: 0, r: f.r + 20 }
  return [
    {
      ...base,
      seed: planets[g.id].seed + 900 + i,
      draw(raw, r) {
        const k = raw as WarKit,
          // Along the line, and how far outside the town.
          at = (a: number, b: number): [number, number] => [
            Math.cos(f.yaw) * a + Math.sin(f.yaw) * b,
            -Math.sin(f.yaw) * a + Math.cos(f.yaw) * b,
          ],
          put = (a: number, b: number, r0: number, draw: (x: number, z: number) => void) => {
            const [x, z] = at(a, b)
            if (clear(x, z, r0)) draw(x, z)
          }
        if (f.wreck) {
          for (let n = 0; n < 7; n++) {
            const a = (n / 7) * 6.28 + r(),
              d = f.r * (0.62 + r() * 0.3)
            put(Math.sin(a) * d, Math.cos(a) * d, 1.4, (x, z) => void rubble(k, x, z, 9, 0x3a3b3f, r))
          }
        } else {
          for (let n = 0; n < 5; n++)
            put(
              (n - 2) * 15 + r() * 4,
              -24 + r() * 8,
              2,
              (x, z) => void sandbags(k, x, z, f.yaw, 7, c.bag, r),
            )
          put(-18, -14, 1.5, (x, z) => void trench(k, x, z, f.yaw, 11, c, r))
          put(20, -16, 1.5, (x, z) => void trench(k, x, z, f.yaw + 0.3, 10, c, r))
          put(4, 26, 1.5, (x, z) => void trench(k, x, z, f.yaw - 0.2, 10, c, r))
          for (let n = 0; n < 4; n++)
            put(
              (n - 1.5) * 19 + r() * 5,
              30 + r() * 9,
              2,
              (x, z) => void sandbags(k, x, z, f.yaw + Math.PI, 6, c.bag, r),
            )
          for (let n = 0; n < 6; n++)
            put(
              (n - 2.5) * 13 + r() * 4,
              -3 + r() * 6,
              1,
              (x, z) => void wire(k, x, z, f.yaw + (r() - 0.5) * 0.4, 9),
            )
          for (let n = 0; n < 13; n++)
            put((r() - 0.5) * 84, 6 + r() * 13, 0.8, (x, z) => void trap(k, x, z, r))
          for (let n = 0; n < 12; n++)
            put((r() - 0.5) * 110, (r() - 0.5) * 100, 1, (x, z) => void stakes(k, x, z, r, 0x1f1a19))
          for (let n = 0; n < 6; n++)
            put(
              (r() - 0.5) * 90,
              (r() - 0.5) * 84,
              1,
              (x, z) => void rubble(k, x, z, 8, n % 2 ? c.stone : 0x38393c, r),
            )
          for (const [a, b] of [
            [14, 8],
            [-16, 12],
            [30, -6],
            [-34, 4],
          ])
            if (clear(...at(a, b), 7)) {
              carcass(k, ...at(a, b), f.yaw + 0.6 + r(), 1.15, r)
              break
            }
          for (const [a, b] of [
            [-6, -27],
            [34, -22],
            [-38, -20],
          ])
            put(a, b, 1, (x, z) => {
              k.at(x, k.ground(x, z), z, r(), () => {
                k.limb(colors.dark, [0, -0.3, 0], [0.25, 4.6, 0], 0.05, 0.04, metal)
                tatters(k, 0.75, 4.3, 0, r() * 0.2)
              })
            })
          put(24, -30, 1, (x, z) => void floodlight(k, x, z, f.yaw + Math.PI, 0xcfe4ff))
        }
      },
    },
    {
      ...base,
      seed: planets[g.id].seed + 950 + i,
      draw(raw, r) {
        for (const p of anchors(g, f.x, f.z, f.r, 8).slice(0, f.wreck ? 1 : 3)) crash(raw as WarKit, f, p, r)
      },
    },
  ]
}
// Torn cloth with a hem in the color of the town.
function tatters(k: Kit, x: number, y: number, z: number, lean = 0) {
  for (const [dx, h] of [
    [-0.34, 2.1],
    [0, 1.5],
    [0.33, 1.85],
  ])
    k.box(0x24252a, x + dx, y - h / 2, z + Math.sin(dx * 5 + lean * 9) * 0.05, 0.33, h, 0.03, {
      rough: 1,
      bevel: 0.01,
      rot: [lean, 0, dx * 0.06],
    })
  k.box(flag - 0x200, x, y - 0.12, z, 1.02, 0.26, 0.05, { rough: 1 }).emblem(x, y - 0.85, z, 0.72, 0, true)
}
function town(g: Ground, t: Ground['towns'][number], i: number): Work[] {
  const c = cloth[g.id],
    floor = g.works.find((w) => w.group === t.id)?.y ?? g.height(t.x, t.z),
    sea = g.water !== null && floor > g.height(t.x, t.z) + 2
  return [
    {
      group: t.id,
      x: t.x,
      y: floor,
      z: t.z,
      yaw: 0,
      r: t.r + 24,
      seed: planets[g.id].seed + 980 + i,
      draw(raw, r) {
        const k = raw as WarKit,
          free = (x: number, z: number, n: number) => {
            const y = g.height(t.x + x, t.z + z)
            return !g.blocked(t.x + x, t.z + z, y + 0.2, y + 3, n) && g.roads[g.index(t.x + x, t.z + z)] < 150
          },
          around = (
            n: number,
            near: number,
            far: number,
            size: number,
            draw: (x: number, z: number, a: number) => void,
          ) => {
            for (let q = 0, done = 0; q < n * 5 && done < n; q++) {
              const a = r() * 6.28,
                d = t.r * (near + r() * (far - near)),
                x = Math.sin(a) * d,
                z = Math.cos(a) * d
              if (!free(x, z, size)) continue
              done++
              draw(x, z, a)
            }
          }
        if (sea) return // the decks are crowded enough
        around(5, 0.96, 1.1, 2.4, (x, z, a) => void shelter(k, x, z, a + (r() - 0.5), c, r))
        around(4, 1.04, 1.16, 2, (x, z, a) => void sandbags(k, x, z, a + Math.PI, 7, c.bag, r))
        around(9, 0.35, 1, 1.5, (x, z) => void rubble(k, x, z, 9, r() < 0.6 ? c.stone : 0x343336, r))
        around(6, 1.05, 1.25, 1, (x, z) => void trap(k, x, z, r))
        around(3, 1.1, 1.22, 1.6, (x, z, a) => void wire(k, x, z, a, 8))
        around(2, 0.98, 1.08, 1, (x, z, a) => void floodlight(k, x, z, a, 0xd8e8ff))
        for (const p of anchors(g, t.x, t.z, t.r + 46, t.r).slice(0, 1)) crash(k, t, p, r)
      },
    },
  ]
}
export function warWorks(g: Ground): Work[] {
  return [...zones(g).fronts.flatMap((f, i) => field(g, f, i)), ...g.towns.flatMap((t, i) => town(g, t, i))]
}
