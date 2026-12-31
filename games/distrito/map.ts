export type V = { x: number; y: number; z: number }
const digits = 1e4
// Rules state of one operator. The same object drives the server and client prediction.
export class Unit {
  id = ''
  team = 0
  bot = false
  x = 0
  y = 0
  z = 0
  vx = 0
  vy = 0
  vz = 0
  aim = 0
  up = 0
  grounded = true
  move = 0
  slide = -1
  carry = 0
  grace = 0
  queuedJump = 0
  jump = false
  slip = false
  tuck = 0 // recent slide press, turns a hard landing into a roll
  stun = 0 // hard landing
  wall = 0 // recent wall contact and its normal
  wx = 0
  wz = 0
  kicks = 1
  skin = 0
  flags = 0
  hill = 0
  firing = false
  queuedShot = 0
  kit = 0
  next = 0
  ammo = 0
  cd = 0
  reload = 0
  reloadFrom = 0 // round count at the start, including while inserting shells
  heat = 0
  ads = false
  serial = 0
  firePoint: V | null = null
  charge = 0 // gadget recharge
  volt = 0 // storm charge, 0 to 100
  dry = false // under a roof
  look = 0 // ticks until the next roof check
  hook = 0 // grapple seconds left
  hx = 0
  hy = 0
  hz = 0
  hb = -1 // block that holds the hook, -1 for none
  pulled = false
  called = false
  casts = 0
  core = false
  hp = 100
  calm = 0 // seconds until health returns
  protect = 0
  respawn = 0
  deathCount = 0
  fallen: { x: number; z: number; head: boolean } | null = null
  impact: { angle: number; n: number; head: boolean; power: number } | null = null
  marked = 0 // revealed by a pulse
  kills = 0
  deaths = 0
  assists = 0
  score = 0
  streak = 0
  best = 0
  walls = 0
  links = 0
  far = 0
  ack = 0
  toJSON() {
    const o: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(this))
      if (v !== null) o[k] = typeof v === 'number' ? Math.round(v * digits) / digits : v
    return o
  }
}
export type Kit = {
  name: string
  role: string
  note: string
  max: number
  delay: number
  power: number
  head: number
  pellets: number
  spread: number // hip-fire cone in radians
  bloom: number // added at full heat
  near: number // full damage range
  range: number
  speed: number
  wall: number // damage factor against structures
  reload: number
  zoom: number // field of view removed while aiming
  kick: number
  gadget: 'bomb' | 'breach' | 'pulse' | 'blast'
  tool: string
  recharge: number
}
export const kits: Kit[] = [
  {
    name: 'Ember · Carbine',
    role: 'Assault',
    note: 'Penetrates light panels',
    max: 24,
    delay: 0.118,
    power: 26,
    head: 1.65,
    pellets: 1,
    spread: 0.01,
    bloom: 0.008,
    near: 34,
    range: 102,
    speed: 5.8,
    wall: 0.82,
    reload: 1.55,
    zoom: 22,
    kick: 1,
    gadget: 'bomb',
    tool: 'Frag bomb',
    recharge: 5.2,
  },
  {
    name: 'Copper · Breacher',
    role: 'Demolition',
    note: 'Tap fire to stop loading shells',
    max: 6,
    delay: 0.7,
    power: 14,
    head: 1.3,
    pellets: 9,
    spread: 0.062,
    bloom: 0.01,
    near: 9,
    range: 30,
    speed: 6,
    wall: 1.5,
    reload: 2.1,
    zoom: 12,
    kick: 2.7,
    gadget: 'breach',
    tool: 'Wall charge',
    recharge: 9,
  },
  {
    name: 'Slate · Marksman',
    role: 'Overwatch',
    note: 'Lethal headshots · Pierces panels',
    max: 9,
    delay: 0.44,
    power: 59,
    head: 1.73,
    pellets: 1,
    spread: 0.034,
    bloom: 0.016,
    near: 76,
    range: 176,
    speed: 5.2,
    wall: 0.9,
    reload: 1.9,
    zoom: 47,
    kick: 2,
    gadget: 'pulse',
    tool: 'Pulse dart',
    recharge: 11,
  },
  {
    name: 'Volt · SMG',
    role: 'Runner',
    note: 'Fast feet, close fights',
    max: 36,
    delay: 0.072,
    power: 17,
    head: 1.45,
    pellets: 1,
    spread: 0.022,
    bloom: 0.02,
    near: 15,
    range: 40,
    speed: 6.7,
    wall: 0.7,
    reload: 1.35,
    zoom: 16,
    kick: 0.62,
    gadget: 'blast',
    tool: 'Launch charge',
    recharge: 7,
  },
]
export const names = ['Rook', 'Vega', 'Moss', 'Tango', 'Iris', 'Bolt', 'Sable', 'Onyx']
export const callsign = (id: string) => names[(+id.slice(2) - 1) % names.length]
// World, collision, navigation grid and radar share the same playable edge.
export const edge = 152
export const railSpan = edge * 2 + 2
export const pillars = [-141, -118, -96, -69, -48, 48, 69, 96, 118, 141]
export const storm = { grapple: 25, carry: 35, strike: 100, reach: 48, radius: 5.2, delay: 0.95 }
export const limits = { time: 180, extra: 30, score: 90, hold: 7, radius: 4.7 }
// Freight train on the elevated line of Central Station. It alternates between both gantries.
export function trainAt(t: number) {
  const n = Math.floor(t / 26),
    k = t - n * 26 - 16,
    side = n % 2 ? -1 : 1
  return {
    x: (k * 40 - (edge + 21)) * side,
    z: side * 24,
    dir: side,
    near: k > -2.5 && k < (edge + 21) / 20,
    on: k > 0 && k < (edge + 21) / 20,
    half: 16,
  }
}
export function layout(rail: boolean) {
  const cover = [[0, 0, 5, 2, 1.05]]
  // The sorting yards split into open rail lanes, stacked freight corridors
  // and loading courts. Leave the base alleys open for a flag runner.
  for (const d of [-1, 1])
    for (const s of [-1, 1]) {
      for (const j of [12, 44, 76, 108, 134]) {
        cover.push([d * (j + 2), s * 132, 10, 3.5, rail ? 4.6 : 3.3], [d * 132, s * (j - 1), 4, 12, 4.2])
        cover.push([d * 89, s * (j - 5), 6, 9, j % 3 ? 3.2 : 6.4])
      }
      cover.push(
        [d * 42, s * 84, 12, 4, 3.3],
        [d * 59, s * 90, 3, 11, 5.5],
        [d * 72, s * 107, 10, 5, 3],
        [d * 13, s * 92, 5, 11, 4.7],
        [d * 26, s * 78, 7, 3, 2.5],
        [d * 12, s * 74, 8, 3, 2.3],
        [d * 62, s * 121, 9, 3, 3.3],
        [d * 107, s * 42, 4, 16, 6.7],
        [d * 110, s * 80, 16, 4, 3.3],
        [d * 121, s * 56, 3, 14, 3.6],
        [d * 121, s * 119, 9, 3, 4.5],
        [d * 113, s * 12, 11, 4, 2.6],
      )
    }
  for (const d of [-1, 1]) {
    cover.push(
      [d * 14, d * -4, 3, 11, 3.2],
      [d * 8, d * 7, 4, 2.8, 2.7],
      [d * 5, d * -12, 3, 4, 2.55],
      [d * 17, d * 16, 5.4, 3, 2.5],
      [d * 3, d * 4, 2.8, 1, 1.19],
    )
    // Forked lanes around the four perimeter depots. The longer spacing leaves
    // a clear sprint across the ring and lets players cut through the corners.
    for (const side of [-1, 1]) {
      cover.push(
        [d * 59, side * 40, 4, 12, 3.4],
        [d * 66, side * 49, 9, 4, rail ? 3.4 : 5.4],
        [d * 46, side * 63, 12, 4, 3.4],
        [d * 32, side * 57, 4, 9, rail ? 5.4 : 3.4],
        [d * 65, side * 67, 7, 4, 2.9],
      )
    }
    cover.push([d * 59, -d * 11, 5, 10, 4.4], [d * 13, -d * 62, 9, 4, 4.4])
    if (rail) cover.push([d * 9, -d * 4, 3, 10, 3.4], [d * 12, d * 15, 3, 6, 3.4])
    else cover.push([d * 9, -d * 4, 5, 3.1, 2.66], [d * 11, d * 19, 4, 2.4, 2.65])
  }
  return cover
}
export const zones = [
  [0, -3],
  [31, 8],
  [64, 8],
  [108, -8],
  [82, -70],
  [34, -32],
  [-8, -36],
  [-8, -64],
  [-33, -109],
  [-64, -72],
  [0, 3],
  [-31, -8],
  [-64, -8],
  [-108, 8],
  [-82, 70],
  [-34, 32],
  [8, 36],
  [8, 64],
  [33, 109],
  [64, 72],
]
export function canStep(x: number, z: number, boxes: number[][]) {
  return (
    Math.max(Math.abs(x), Math.abs(z)) < edge &&
    !boxes.some(([a, b, w, h]) => Math.abs(x - a) < w / 2 + 0.37 && Math.abs(z - b) < h / 2 + 0.37)
  )
}
export function trace(x: number, z: number, dx: number, dz: number, dy: number, list: number[][]) {
  let far = 2 * edge
  for (const [a, b, w, l, h] of list) {
    const x0 = (a - w / 2 - x) / (dx || 1e-9),
      x1 = (a + w / 2 - x) / (dx || 1e-9),
      z0 = (b - l / 2 - z) / (dz || 1e-9),
      z1 = (b + l / 2 - z) / (dz || 1e-9)
    const near = Math.max(0, Math.min(x0, x1), Math.min(z0, z1)),
      end = Math.min(Math.max(x0, x1), Math.max(z0, z1))
    if (near <= end && near < far && Math.min(1.65 + dy * near, 1.65 + dy * end) <= h) far = near
  }
  return far
}
