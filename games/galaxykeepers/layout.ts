// Cabin plans. Most hulls share one box-shaped cabin. The Million Falcon has its own round one.
// Collision, pathfinding, crew duties, cameras and lamps all read the same plan.
import type { Box, Spot, V } from './ground'

export const deck = 1.2 // ship floor height above the landing pad
export const falconFrame = 5
type At = [x: number, z: number]
type Glow = V & { color: number; power: number; range: number }
export type Duty = 'work' | 'watch' | 'stretch'
export type Layout = {
  holds: (x: number, z: number) => boolean // floor plan of the cabin
  near: (x: number, z: number) => boolean // pathfinding treats the floor here as the deck
  grid: [x: number, z: number, columns: number, rows: number]
  curved?: boolean // needs the finer pathfinding
  wide: number // half width of the strip that scenery keeps clear
  spots: Spot[]
  pad: V // teleporter plate
  seats: { at: At; out: At }[] // helm, dorsal turret, belly turret
  mounts: V[] // muzzles seen from outside: nose, dorsal, belly
  eye: V // camera of a pilot who sits in the cockpit
  start: At[] // where the crew wakes up
  home: At // late arrivals and lost bodies
  entry: At // first safe step past the ramp
  rack: (n: number) => At // tidy rows of cargo
  hold: [x0: number, x1: number, z0: number, z1: number] // scooped cargo drops in here
  fallen: (n: number) => At
  revive: At
  lamps: Glow[]
  alert: Glow
  doll: number // y of the small roof turret
  // Crewmate routines.
  bay: At[]
  duties: [...at: At, ...look: At, duty: Duty][]
  pairs: [At, At][]
  dance: { at: At; face: At }[]
  bench: At
  unload: At
  gunners: [At, At]
  relay: At
  reach: number // how close to those is close enough
}

const classic: Layout = {
  holds: (x, z) => Math.abs(x) < 3.6 && z > -9.4 && z < 7.6,
  near: (x, z) => Math.abs(x) < 4.4 && z > -10 && z < 12,
  grid: [-6, -12, 26, 26],
  wide: 9,
  pad: { x: -2.55, y: deck, z: -4.75 },
  spots: [
    { id: 'helm', x: 0, y: deck + 0.9, z: -7, label: 'Take the helm' },
    { id: 'map', x: 0, y: deck + 0.9, z: -3.4, label: 'Star map' },
    { id: 'bench', x: -2.9, y: deck + 0.9, z: 1.2, label: 'Weapon bench · Guns and ammo' },
    { id: 'comms', x: 2.9, y: deck + 1, z: -1.2, label: 'Comms map' },
    { id: 'cargo', x: 2.7, y: deck + 0.6, z: 3.8, label: 'Stow your loot' },
    { id: 'tele', x: -3.1, y: deck + 1.15, z: -4.75, label: 'Teleporter' },
    { id: 'deck', x: 3, y: deck + 1.1, z: -4.8, label: 'Play the mixtape' },
    { id: 'lever', x: -1.95, y: deck + 1.2, z: 6.7, label: 'Close the ship door' },
    { id: 'release', x: -1.95, y: 1.55, z: 7.95, label: 'Open the ship door' },
    { id: 'gun1', x: -2.95, y: deck + 0.9, z: -1.2, label: 'Man the dorsal turret' },
    { id: 'gun2', x: 2.95, y: deck + 0.9, z: 0.95, label: 'Man the belly turret' },
    { id: 'relay', x: 2.35, y: deck + 1.35, z: 7.05, label: 'Reroute power to the shields', hold: 1.6 },
  ],
  seats: [
    { at: [0, -7], out: [0, -6] },
    { at: [-2.35, -1.2], out: [-1.9, -1.2] },
    { at: [2.35, 0.95], out: [1.9, 0.95] },
  ],
  mounts: [
    { x: 0, y: 1.6, z: -11 },
    { x: 0, y: 6.1, z: -4.6 },
    { x: 0, y: -0.7, z: 1.2 },
  ],
  eye: { x: 0, y: deck + 1.32, z: -7.1 },
  start: [
    [-1.2, 0],
    [1.2, 0.4],
    [-1.4, 2.4],
    [1.4, 2.8],
    [0, 5],
    [-0.8, 5.4],
    [0.8, 5.6],
    [0, 1.4],
  ],
  home: [0, 3],
  entry: [0, 4],
  rack: (n) => [1.1 + (n % 4) * 0.6, 2.7 + (Math.floor(n / 4) % 4) * 0.9],
  hold: [1.4, 2.8, 3, 5.4],
  fallen: (n) => [1.7, 3 + n * 0.36],
  revive: [-1.6, 3],
  lamps: [
    { x: 0, y: deck + 2.7, z: -5.4, color: 0xffd9a0, power: 9, range: 9 },
    { x: 0, y: deck + 2.7, z: -0.8, color: 0xffd9a0, power: 10, range: 9 },
    { x: 0, y: deck + 2.7, z: 4.4, color: 0xffcf94, power: 10, range: 9 },
    { x: 0, y: deck + 1.3, z: -3.4, color: 0x4fd6ff, power: 3.5, range: 5 },
  ],
  alert: { x: 0, y: deck + 2.6, z: 1.5, color: 0xff2a18, power: 9, range: 11 },
  doll: 5.7,
  bay: [
    [-1.2, 0.4],
    [1.4, 1.2],
    [-1.3, 2.7],
    [0.4, 2.3],
    [-0.2, 4.8],
    [1, -5.4],
    [-1.4, -5.2],
    [1.5, -2.6],
  ],
  duties: [
    [-2.05, 1.2, -2.9, 1.2, 'work'],
    [1.8, -5.6, 2.9, -8, 'watch'],
    [1.85, -1.2, 2.9, -1.2, 'work'],
    [-1.8, -5.3, 0, -7.3, 'stretch'],
    [1.6, 3.6, 2.9, 3.8, 'work'],
    [-1.55, 3.3, 0, 5.5, 'stretch'],
  ],
  pairs: [
    [
      [-0.93, -1.6],
      [0.93, -1.6],
    ],
    [
      [-0.93, 2.2],
      [0.93, 2.2],
    ],
  ],
  dance: [
    { at: [1.25, -1.65], face: [0, 0] },
    { at: [-1.25, -1.65], face: [0, 0] },
    { at: [1.25, 2.3], face: [0, 1] },
    { at: [-1.25, 2.3], face: [0, 1] },
  ],
  bench: [-2, 1.2],
  unload: [1.4, 2.6],
  gunners: [
    [-2, -1.2],
    [2, 0.95],
  ],
  relay: [2.1, 6.2],
  reach: 0.75,
}

// ---- Million Falcon ----
// A saucer around `middle`, with a ladder well in its core, a ring corridor and round rooms hanging off it.
export const middle = -2.5
export const falcon = {
  rim: 10, // outer radius of the saucer
  well: 1.7,
  ring: [2.4, 4.8],
  lounge: { x: -6.3, z: middle - 0.9, r: 3 },
  table: { x: -6.15, z: middle - 0.9, r: 0.8 },
  deckhouse: { x: -5.2, z: middle + 4.9, r: 2.2 }, // teleporter and clone pod
  engine: { x: 5.2, z: middle + 4.9, r: 2.2 },
  core: { x: 5.95, z: middle + 5.6, r: 0.85 }, // hyperdrive
  bunks: { x: 6.95, z: middle + 0.9, r: 1.65 },
  front: { x: 0, z: middle - 7, w: 3.1, d: 2.2 },
  cockpit: { x: 9, z: -10.9, w: 1.35, nose: -12.4 },
  tunnel: -5, // z of the corridor that leads out to the cockpit
  tall: 3.2, // solid ceiling above the deck
}
// Exact distance to each shape, negative inside. Joining them with a soft minimum rounds every door jamb.
const disc = (x: number, z: number, q: { x: number; z: number; r: number }) =>
  Math.hypot(x - q.x, z - q.z) - q.r
const slab = (x: number, z: number, cx: number, cz: number, w: number, d: number, r: number) => {
  const a = Math.abs(x - cx) - w + r,
    b = Math.abs(z - cz) - d + r
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r
}
const hall = (x: number, z: number, x0: number, z0: number, x1: number, z1: number, r: number) => {
  const dx = x1 - x0,
    dz = z1 - z0,
    t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - x0 - dx * t, z - z0 - dz * t) - r
}
const soft = (a: number, b: number, k = 0.4) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k
  return Math.min(a, b) - h * h * k * 0.25
}
const q = falcon
export function plan(x: number, z: number) {
  const r = Math.hypot(x, z - middle),
    [inner, outer] = q.ring
  let d = Math.abs(r - (inner + outer) / 2) - (outer - inner) / 2
  d = soft(d, disc(x, z, { x: 0, z: middle, r: q.well }), 0.1)
  // Doors of the ladder well, fore and aft.
  d = soft(d, slab(x, z, 0, middle, 0.85, 2.9, 0.05), 0.2)
  d = soft(d, disc(x, z, q.lounge))
  d = soft(d, disc(x, z, q.deckhouse))
  d = soft(d, hall(x, z, -3, middle + 2.6, q.deckhouse.x, q.deckhouse.z, 0.85))
  d = soft(d, disc(x, z, q.engine))
  d = soft(d, hall(x, z, 3, middle + 2.6, q.engine.x, q.engine.z, 0.85))
  d = soft(d, disc(x, z, q.bunks))
  d = soft(d, hall(x, z, 3.8, middle + 0.5, q.bunks.x, q.bunks.z, 0.8))
  d = soft(d, slab(x, z, q.front.x, q.front.z, q.front.w, q.front.d, 1.6))
  d = soft(d, hall(x, z, 0, middle - 4, 0, middle - 6, 1.5))
  // Cargo hold, its side door and the slot of the ramp.
  d = soft(d, slab(x, z, 0, 3.75, 2.8, 3.25, 1.25))
  d = soft(d, hall(x, z, -2.4, middle + 5, -4, middle + 5, 0.8))
  d = soft(d, slab(x, z, 0, 7, 1.62, 1, 0.02), 0.1)
  d = soft(d, hall(x, z, 3.6, q.tunnel, q.cockpit.x, q.tunnel, 1.05))
  d = soft(d, hall(x, z, q.cockpit.x, q.tunnel, q.cockpit.x, -9, 1.05))
  return soft(d, slab(x, z, q.cockpit.x, -10.6, q.cockpit.w, 1.8, 0.45))
}
// Cover a region with as few upright boxes as possible.
const cell = 0.2
function cover(fill: (x: number, z: number) => boolean, x0: number, z0: number, x1: number, z1: number) {
  const cols = Math.round((x1 - x0) / cell),
    rows = Math.round((z1 - z0) / cell),
    todo = new Uint8Array(cols * rows),
    out: Pick<Box, 'x' | 'z' | 'w' | 'd'>[] = []
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++)
      if (fill(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell)) todo[i + j * cols] = 1
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      if (!todo[i + j * cols]) continue
      const full = (k: number, from: number, to: number) => {
        for (let n = from; n < to; n++) if (!todo[n + k * cols]) return false
        return true
      }
      let w = 1,
        d = 1
      while (i + w < cols && todo[i + w + j * cols]) w++
      // Prefer the longer direction, so curved walls do not fall apart into crumbs.
      let tall = 1
      while (j + tall < rows && todo[i + (j + tall) * cols]) tall++
      if (tall > w) {
        d = tall
        w = 1
        const column = (k: number) => {
          for (let n = j; n < j + d; n++) if (!todo[k + n * cols]) return false
          return true
        }
        while (i + w < cols && column(i + w)) w++
      } else while (j + d < rows && full(j + d, i, i + w)) d++
      for (let b = j; b < j + d; b++) for (let a = i; a < i + w; a++) todo[a + b * cols] = 0
      out.push({ x: x0 + (i + w / 2) * cell, z: z0 + (j + d / 2) * cell, w: w * cell, d: d * cell })
    }
  return out
}
// The bench hugs the outer wall of the lounge, open toward the corridor.
export const sofa = { from: 0.95, to: 4.8, inner: 2.2 } // angles measured from +x toward +z
const onSofa = (x: number, z: number) => {
  const dx = x - q.lounge.x,
    dz = z - q.lounge.z,
    a = (Math.atan2(dz, dx) + 6.2832) % 6.2832
  return Math.hypot(dx, dz) > sofa.inner && a > sofa.from && a < sofa.to && plan(x, z) < 0.1
}
const inHull = (x: number, z: number, grow = 0) =>
  Math.hypot(x, z - middle) < q.rim - 0.15 + grow || slab(x, z, q.cockpit.x, -8.3, 1.7, 4.4, 0.6) < grow
let solids: Box[] | undefined
export function falconSolids() {
  if (solids) return solids
  const out: Box[] = [],
    put = (list: ReturnType<typeof cover>, y0: number, y1: number) => {
      for (const b of list) out.push({ ...b, y: (y0 + y1) / 2, h: y1 - y0, look: 'ship' })
    },
    box = (x: number, z: number, w: number, d: number, h: number) =>
      out.push({ x, z, w, d, h, y: deck + h / 2, look: 'ship' }),
    all = [-11, -13, 11, 8] as const,
    room = (x: number, z: number) => plan(x, z) < 0.3
  // Floor and roof follow the outline. Nobody fits under the belly.
  put(
    cover((x, z) => inHull(x, z) && z < 7.5, ...all),
    -0.2,
    deck,
  )
  put(
    cover((x, z) => room(x, z) && z < 7.5, ...all),
    deck + q.tall,
    deck + q.tall + 0.9,
  )
  const wall = (x: number, z: number) => plan(x, z) >= 0 && z < 7.5
  put(
    cover((x, z) => wall(x, z) && plan(x, z) < 0.55, ...all),
    deck,
    deck + q.tall,
  )
  // Outer skin, so nobody walks into the gap behind the rooms from outside.
  put(
    cover((x, z) => wall(x, z) && plan(x, z) >= 0.55 && inHull(x, z) && !inHull(x, z, -0.45), ...all),
    deck,
    deck + q.tall + 0.9,
  )
  put([{ x: 0, z: 7.3, w: 3.4, d: 0.4 }], deck + 2.75, deck + q.tall + 0.9) // above the ramp
  put(cover(onSofa, -10, -7, -3, 0), deck, deck + 0.45)
  put(
    cover((x, z) => disc(x, z, q.table) < 0, -8, -5, -4, -2),
    deck,
    deck + 0.78,
  )
  put(
    cover((x, z) => disc(x, z, q.core) < 0, 5, 2, 7.2, 4.4),
    deck,
    deck + 2.6,
  )
  box(0, q.front.z + 0.1, 1.5, 1.5, 0.84) // star map
  box(-2.72, q.front.z, 0.8, 2.3, 0.94) // weapon bench
  box(2.72, q.front.z, 0.8, 2, 1.2) // comms
  box(q.cockpit.x, -12, 2.7, 0.8, 0.85) // cockpit console
  box(q.cockpit.x, -11.1, 0.5, 0.9, 0.6) // pedestal between the seats
  box(-5.6, middle + 6.45, 1.1, 1, 2.3) // clone pod
  box(-5.1, middle - 3.55, 1, 0.5, 1) // tape deck
  box(8.25, middle + 0.9, 0.7, 2, 0.5) // lower bunk
  box(-7.05, middle + 4.9, 0.5, 1.6, 2.3) // teleporter coil
  for (const s of [-1, 1]) box(s * 1.5, middle, 0.35, 0.8, 1.1) // gunner stations
  return (solids = out)
}

const million: Layout = {
  holds: (x, z) => z < 7.6 && plan(x, z) < 0.35,
  near: (x, z) => (inHull(x, z, 0.5) && z < 7.6) || (Math.abs(x) < 1.6 && z > 7 && z < 12),
  grid: [-12, -14, 25, 28],
  curved: true,
  wide: 12.5,
  pad: { x: -5.95, y: deck, z: middle + 4.9 },
  spots: [
    { id: 'helm', x: 8.36, y: deck + 0.9, z: -10.8, label: 'Take the helm' },
    { id: 'map', x: 0, y: deck + 0.9, z: q.front.z + 0.1, label: 'Star map' },
    { id: 'bench', x: -2.5, y: deck + 0.9, z: q.front.z, label: 'Weapon bench · Guns and ammo' },
    { id: 'comms', x: 2.5, y: deck + 1, z: q.front.z, label: 'Comms map' },
    { id: 'cargo', x: 2.3, y: deck + 0.6, z: 3.6, label: 'Stow your loot' },
    { id: 'tele', x: -6.55, y: deck + 1.15, z: middle + 4.9, label: 'Teleporter' },
    { id: 'deck', x: -5.1, y: deck + 1.1, z: middle - 3.45, label: 'Play the mixtape' },
    { id: 'lever', x: -1.95, y: deck + 1.2, z: 6.7, label: 'Close the ship door' },
    { id: 'release', x: -1.95, y: 1.55, z: 7.95, label: 'Open the ship door' },
    { id: 'gun1', x: -1.25, y: deck + 0.9, z: middle, label: 'Climb to the dorsal turret' },
    { id: 'gun2', x: 1.25, y: deck + 0.9, z: middle, label: 'Climb to the belly turret' },
    {
      id: 'relay',
      x: 5.4,
      y: deck + 1.35,
      z: middle + 5.05,
      label: 'Reroute power to the shields',
      hold: 1.6,
    },
  ],
  seats: [
    { at: [8.36, -10.75], out: [9, -9.2] },
    { at: [-0.95, middle], out: [-0.3, middle + 0.2] },
    { at: [0.95, middle], out: [0.3, middle - 0.2] },
  ],
  mounts: [
    { x: 0, y: 2.5, z: -15.6 },
    { x: 0, y: 6.1, z: middle },
    { x: 0, y: -0.35, z: middle },
  ],
  eye: { x: 8.36, y: deck + 1.36, z: -10.85 },
  start: [
    [-1.2, 1.3],
    [0.5, 1.5],
    [-1.6, 2.9],
    [0.2, 3],
    [-1.2, 4.5],
    [0.5, 4.7],
    [-0.4, 5.9],
    [-2, 0.5],
  ],
  home: [-0.4, 3],
  entry: [-0.3, 4.6],
  rack: (n) => [1.35 + (n % 3) * 0.55, 1.9 + (Math.floor(n / 3) % 5) * 0.8],
  hold: [1.2, 2.3, 2, 5.2],
  fallen: (n) => [-1.6, 2 + n * 0.45],
  revive: [-4.3, middle + 5.5],
  lamps: [
    { x: -6.3, y: deck + 2.5, z: -3.4, color: 0xffd3a0, power: 14, range: 7 },
    { x: -6.15, y: deck + 1.15, z: -3.4, color: 0x58ffd0, power: 4.5, range: 3.5 },
    { x: 0, y: deck + 2.5, z: 2.3, color: 0xffcf94, power: 14, range: 7 },
    { x: 0, y: deck + 2.5, z: 5.4, color: 0xffcf94, power: 12.2, range: 7 },
    { x: 5.1, y: deck + 2, z: 2, color: 0x5ab4ff, power: 14, range: 6 },
    { x: -5, y: deck + 2.4, z: 2.3, color: 0xbfe6e0, power: 12.2, range: 6 },
    { x: 0, y: deck + 2.5, z: -9.2, color: 0xffd9a0, power: 14, range: 7 },
    { x: 0, y: deck + 2.5, z: -6.1, color: 0xffe3bd, power: 8.8, range: 6 },
    { x: 3.6, y: deck + 2.4, z: -2.6, color: 0xffe3bd, power: 8.8, range: 6 },
    { x: -3.4, y: deck + 2.4, z: -0.4, color: 0xffe3bd, power: 7, range: 5 },
    { x: 6.9, y: deck + 2.3, z: -5, color: 0xffe3bd, power: 8.8, range: 6 },
    { x: 9, y: deck + 2.1, z: -9.4, color: 0xffb070, power: 6.1, range: 5 },
    { x: 6.8, y: deck + 2, z: -1.6, color: 0xff9f58, power: 8.8, range: 5 },
    { x: 0, y: deck + 2.5, z: middle, color: 0x86ffd0, power: 6.1, range: 4 },
  ],
  alert: { x: 0, y: deck + 2.5, z: 1.2, color: 0xff2a18, power: 9, range: 11 },
  doll: 4.72,
  bay: [
    [-1.3, 1.6],
    [0.6, 2],
    [-1.5, 3.4],
    [-0.2, 3.6],
    [-0.6, 5],
    [-3.5, -3.6],
    [3.6, -2.4],
    [0, -7.2],
  ],
  duties: [
    [-1.75, q.front.z, -2.72, q.front.z, 'work'],
    [9, -8.9, 9, -14, 'watch'],
    [1.75, q.front.z, 2.72, q.front.z, 'work'],
    [-4.5, -4.4, -6.2, -3.4, 'watch'],
    [4.6, middle + 4.1, 6.05, middle + 5.7, 'work'],
    [0.5, 3.4, 2.3, 3.6, 'work'],
    [6.6, middle + 0.7, 8.2, middle + 0.9, 'stretch'],
  ],
  pairs: [
    [
      [-4.4, -4.2],
      [-4.4, -2.5],
    ],
    [
      [-1.3, 3.2],
      [0.5, 3.2],
    ],
  ],
  dance: [
    { at: [-4.5, -4.3], face: [-4.5, -3] },
    { at: [-4.5, -2.5], face: [-4.5, -4] },
    { at: [-5.2, -5], face: [-4.6, -3.4] },
    { at: [-5, -1.9], face: [-4.6, -3.4] },
  ],
  bench: [-1.75, q.front.z],
  unload: [0.6, 3],
  gunners: [
    [-0.3, middle],
    [0.3, middle],
  ],
  relay: [4.6, middle + 4.3],
  reach: 0.5,
}
export const layoutOf = (frame: number) => (frame === falconFrame ? million : classic)
