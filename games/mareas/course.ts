// Hole blueprints. Tee at (0, -1.7), play runs toward -z. All tees and cups are flattened by the compiler.
export type Pt = [x: number, z: number, corner?: number]
export type Box = [x: number, z: number, w: number, d: number, turn?: number]
export type Zone = {
  k: 'void' | 'sand' | 'slick' | 'boost' | 'wind' | 'belt' | 'jet'
  box?: Box
  disc?: [x: number, z: number, r: number]
  dir?: [x: number, z: number] // acceleration, or surface speed for belts
  lift?: number
}
export type Mover =
  | { k: 'slide'; at: Pt; by: Pt; w: number; d: number; speed: number; phase?: number; look: 'gate' | 'crab' }
  | { k: 'ferry'; at: Pt; by: Pt; w: number; d: number; speed: number; phase?: number }
  | { k: 'spin'; at: Pt; len: number; speed: number; phase?: number }
  | { k: 'disc'; at: Pt; r: number; speed: number }
  | { k: 'blade'; at: Pt; w: number; d: number; speed: number }
  | { k: 'swing'; at: Pt; by: Pt; r: number; speed: number; phase?: number }
  | { k: 'clam'; at: Pt; w: number; d: number; speed: number; phase?: number }
export type Track =
  | { k: 'tube'; pts: [number, number, number][]; exit: number; look: 'cannon' | 'pipe' | 'glass' }
  | { k: 'loop'; at: Pt; r: number; shift: number; run: number }
export type Post = { at: Pt; r: number; kick?: number }
export type Plan = {
  name: string
  hint: string
  par: number
  cup: Pt
  pearl: Pt
  out: Pt[][]
  open?: Box[]
  rise?: (x: number, z: number) => number
  zones?: Zone[]
  blocks?: Box[]
  posts?: Post[]
  movers?: Mover[]
  tracks?: Track[]
}
export const courses = [
  { id: 'harbour', name: 'Sunny harbour' },
  { id: 'lighthouse', name: 'Storm lighthouse' },
  { id: 'garden', name: 'Glass garden' },
] as const
// Smooth 0..1 step
export const ease = (v: number) => {
  const f = v < 0 ? 0 : v > 1 ? 1 : v
  return f * f * (3 - 2 * f)
}
const mound = (x: number, z: number, cx: number, cz: number, r: number, h: number) => {
  const f = 1 - ((x - cx) ** 2 + (z - cz) ** 2) / (r * r)
  return f > 0 ? h * f * f : 0
}
const bowl = (x: number, z: number, cx: number, cz: number, r: number, h: number) =>
  h * Math.min(1.3, ((x - cx) ** 2 + (z - cz) ** 2) / (r * r))
const rect = (x0: number, x1: number, z0: number, z1: number, corner = 0.9): Pt[] => [
  [x0, z0, corner],
  [x1, z0, corner],
  [x1, z1, corner],
  [x0, z1, corner],
]
const ringPts = (cx: number, cz: number, r: number, from: number, to: number, n = 16): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n
    return [cx + Math.sin(a) * r, cz + Math.cos(a) * r, 0]
  })
const harbour: Plan[] = [
  {
    name: 'First breeze',
    hint: 'Straight over the hump. Hit it firmly.',
    par: 2,
    cup: [0, -14.5],
    pearl: [2.3, -16.1],
    out: [
      [
        [-2, 0],
        [2, 0],
        [2, -8],
        [3, -11],
        [3, -17],
        [-3, -17],
        [-3, -11],
        [-2, -8],
      ],
    ],
    rise: (x, z) => mound(x, z, 0, -7.5, 3.2, 0.34),
    posts: [
      { at: [-1.7, -11.6], r: 0.24 },
      { at: [1.7, -11.6], r: 0.24 },
    ],
  },
  {
    name: 'The jetty',
    hint: 'Bank off the big curve to turn the corner.',
    par: 3,
    cup: [7.2, -10],
    pearl: [-1.4, -8.4],
    out: [
      [
        [-2, 0],
        [2, 0],
        [2, -8, 0.5],
        [9, -8],
        [9, -12],
        [-2, -12, 3.6],
      ],
    ],
    blocks: [[4.4, -8.75, 0.5, 1.5]],
  },
  {
    name: 'Salt bend',
    hint: 'Ride the banked corners. Stay out of the sand.',
    par: 3,
    cup: [4, -16],
    pearl: [5.4, -7.7],
    out: [
      [
        [-2, 0],
        [2, 0],
        [2, -7, 0.6],
        [6, -7, 1.8],
        [6, -18],
        [2, -18],
        [2, -11, 0.6],
        [-2, -11, 1.8],
      ],
    ],
    rise: (x, z) => mound(x, z, 6.2, -6.8, 3, 1) + mound(x, z, -2.2, -11.2, 3, 1),
    zones: [{ k: 'sand', disc: [4.5, -12, 1.05] }],
  },
  {
    name: 'Ferry crossing',
    hint: 'Catch the ferry, or creep along the plank on the left.',
    par: 3,
    cup: [1.5, -17],
    pearl: [3.4, -5.6],
    out: [rect(-4, 4, 0, -20, 1.2)],
    open: [[4, -10, 0.6, 4.6]],
    zones: [{ k: 'void', box: [0.65, -10, 6.7, 4.4] }],
    movers: [{ k: 'ferry', at: [0.6, -10], by: [1.9, 0], w: 2.7, d: 4.36, speed: 0.8 }],
  },
  {
    name: 'Riptide',
    hint: 'The banks lean toward the pool. Aim wide.',
    par: 3,
    cup: [0, -17.4],
    pearl: [0, -15],
    out: [rect(-4.6, 4.6, 0, -20, 2)],
    rise: (x, z) => 0.17 * Math.max(0, Math.abs(x) - 2.2) * ease((-z - 4) / 2) * ease((z + 16) / 2),
    zones: [{ k: 'void', box: [0, -10, 4.4, 7.6] }],
  },
  {
    name: 'Red tide',
    hint: 'Time the gate, then dodge the crabs.',
    par: 3,
    cup: [0, -18.4],
    pearl: [-2.4, -13.6],
    out: [rect(-3, 3, 0, -20.4, 1.2)],
    rise: (_, z) => (z < -9.5 && z > -17 ? 0.16 * (1 - Math.cos(((-z - 9.5) / 7.5) * Math.PI * 4)) : 0),
    blocks: [
      [-2.35, -7, 1.3, 0.6],
      [2.35, -7, 1.3, 0.6],
    ],
    movers: [
      { k: 'slide', at: [0, -7], by: [1.5, 0], w: 1.7, d: 0.44, speed: 1.5, look: 'gate' },
      { k: 'slide', at: [0, -11.4], by: [2.1, 0], w: 1, d: 0.7, speed: 1.3, look: 'crab' },
      { k: 'slide', at: [0, -15.1], by: [2.1, 0], w: 1, d: 0.7, speed: 1.7, phase: 2, look: 'crab' },
    ],
  },
  {
    name: 'The old mill',
    hint: 'Slip through the door between two blades, or take the sandy side path.',
    par: 3,
    cup: [0, -16.6],
    pearl: [3, -11.6],
    out: [rect(-3.5, 3.5, 0, -19, 1.2)],
    rise: (_, z) => 0.5 * ease((-z - 4.5) / 3) * ease((z + 15) / 3),
    zones: [{ k: 'sand', box: [2.9, -10, 1.2, 1.8] }],
    blocks: [
      [-2.05, -10, 2.9, 1.9],
      [1.4, -10, 1.6, 1.9],
    ],
    movers: [{ k: 'blade', at: [0, -8.9], w: 1.2, d: 0.3, speed: 0.85 }],
  },
  {
    name: 'Cannon cove',
    hint: 'Roll into the cannon to fly across, or walk the long pier.',
    par: 3,
    cup: [-0.3, -20.4],
    pearl: [6.3, -21.9],
    out: [
      [
        [-2.2, 0],
        [2.2, 0],
        [2.2, -4.2, 0.5],
        [7, -4.2, 1.4],
        [7, -23, 1.6],
        [-3.4, -23, 1.6],
        [-3.4, -17.4, 1.2],
        [4.4, -17.4, 0.5],
        [4.4, -7, 0.6],
        [2.2, -7, 0.4],
        [2.2, -9.2, 1.4],
        [-2.2, -9.2, 1.4],
      ],
    ],
    rise: (x, z) => (z < -16 ? 0.4 * ease((Math.abs(x + 0.3) - 1.2) / 2.2) * ease((-z - 17) / 2) : 0),
    tracks: [
      {
        k: 'tube',
        pts: [
          [0, 0.16, -7.4],
          [0, 0.22, -8.4],
          [0, 0.85, -9.7],
          [0, 1.5, -10.7],
        ],
        exit: 11.6,
        look: 'cannon',
      },
    ],
  },
  {
    name: 'Harbour loop',
    hint: 'Hit the arrows at speed to clear the loop.',
    par: 3,
    cup: [3, -19.4],
    pearl: [-1.8, -11.6],
    out: [
      [
        [-2.4, 0],
        [2.4, 0],
        [2.4, -5.5],
        [3.6, -7.5],
        [3.6, -13.6],
        [6.6, -16],
        [6.6, -22.6, 2],
        [-0.8, -22.6, 2],
        [-0.8, -16.6],
        [-2.4, -13.5],
      ],
    ],
    rise: (x, z) => bowl(x, z, 3, -19.4, 3.8, 0.62) * ease((-z - 13.6) / 3),
    zones: [{ k: 'boost', box: [0, -6.4, 1.5, 2.4], dir: [0, -18] }],
    blocks: [
      [-1.02, -9, 0.96, 0.5],
      [2.08, -9, 3.04, 0.5],
    ],
    tracks: [{ k: 'loop', at: [0, -9], r: 1.25, shift: 1.3, run: 1 }],
  },
]
const lighthouse: Plan[] = [
  {
    name: 'Lantern walk',
    hint: 'The path is crowned. Keep to the ridge.',
    par: 2,
    cup: [0, -15],
    pearl: [-1.6, -16.4],
    out: [
      [
        [-2.2, 0],
        [2.2, 0],
        [2.2, -17.4],
        [-2.2, -17.4],
      ],
    ],
    rise: (x, z) => 0.32 * (1 - (x / 2.2) ** 2) * ease((-z - 3) / 2.5) * ease((z + 13.8) / 2.5),
    zones: [
      { k: 'sand', box: [-1.95, -9, 0.5, 5] },
      { k: 'sand', box: [1.95, -9, 0.5, 5] },
    ],
  },
  {
    name: 'Swinging anchor',
    hint: 'No rails on the bridge. Go when the anchor is high.',
    par: 3,
    cup: [1.1, -18.6],
    pearl: [-2.2, -15.9],
    out: [
      [
        [-3, 0],
        [3, 0],
        [3, -5.4],
        [1.1, -7.4, 0.5],
        [1.1, -14, 0.5],
        [3, -15.6],
        [3, -21, 1.4],
        [-3, -21, 1.4],
        [-3, -15.6],
        [-1.1, -14, 0.5],
        [-1.1, -7.4, 0.5],
        [-3, -5.4],
      ],
    ],
    open: [[0, -10.7, 2.6, 6.2]],
    movers: [{ k: 'swing', at: [0, -10.7], by: [2.6, 0], r: 0.5, speed: 1.7 }],
  },
  {
    name: 'Crosswind',
    hint: 'The gale bends your ball to the right. Aim left.',
    par: 3,
    cup: [-1.4, -17.4],
    pearl: [-3, -10.4],
    out: [rect(-3.5, 3.5, 0, -20, 1.3)],
    open: [[3.5, -10, 0.6, 6]],
    zones: [
      { k: 'void', box: [3.1, -10, 1.2, 6] },
      { k: 'wind', box: [0, -10, 7, 11], dir: [2.4, 0] },
    ],
    blocks: [[-0.4, -8, 1.9, 0.44]],
  },
  {
    name: 'Spiral stair',
    hint: 'Climb the steps, take the turn and roll back down.',
    par: 3,
    cup: [6.2, -3.6],
    pearl: [-1, -12.6],
    zones: [{ k: 'boost', box: [3, -12.2, 2, 2.4], dir: [15, 0] }],
    out: [
      [
        [-2, 0],
        [2, 0],
        [2, -9.6, 1],
        [4, -9.6, 1],
        [4, 0],
        [8, 0],
        [8, -14, 3.6],
        [-2, -14, 3.6],
      ],
    ],
    rise: (x, z) => {
      const up = 0.3 * ease((-z - 4) / 1.2) + 0.3 * ease((-z - 7) / 1.2),
        down = 0.75 - 0.35 * ease((z + 9.5) / 1.5) - 0.4 * ease((z + 6.8) / 1.5),
        f = ease((x - 2) / 2)
      return up + (down - up) * f
    },
  },
  {
    name: 'Turning lamp',
    hint: 'The platform carries your ball around. Lead your shot.',
    par: 3,
    cup: [0, -18.6],
    pearl: [3.4, -10],
    out: [
      [
        [-1.7, 0],
        [1.7, 0],
        [1.7, -5.8, 0.6],
        [4, -8, 1],
        [4, -12, 1],
        [2.2, -14, 0.6],
        [2.2, -20.6],
        [-2.2, -20.6],
        [-2.2, -14, 0.6],
        [-4, -12, 1],
        [-4, -8, 1],
        [-1.7, -5.8, 0.6],
      ],
    ],
    posts: [{ at: [0, -10], r: 0.6 }],
    movers: [{ k: 'disc', at: [0, -10], r: 3.1, speed: 0.75 }],
  },
  {
    name: "Keeper's pipes",
    hint: 'Three pipes, three exits. One of them is very good.',
    par: 3,
    cup: [1.8, -18.6],
    pearl: [-3.4, -18.4],
    out: [rect(-4, 4, 0, -8.4, 1), rect(-4.2, 4.2, -13, -22, 1.4)],
    zones: [{ k: 'sand', disc: [-1.2, -17.6, 1.1] }],
    tracks: [
      {
        k: 'tube',
        pts: [
          [-2.7, 0.16, -7],
          [-2.7, 0.3, -8],
          [-1.6, 1.3, -10],
          [1.6, 1.3, -11.6],
          [2.5, 0.5, -13.2],
          [2.5, 0.2, -14.2],
        ],
        exit: 5.1,
        look: 'pipe',
      },
      {
        k: 'tube',
        pts: [
          [0, 0.16, -7],
          [0, 0.4, -8],
          [0, 2, -9.8],
          [0, 1.8, -11.8],
          [-0.6, 0.5, -13.3],
          [-0.9, 0.2, -14.2],
        ],
        exit: 5,
        look: 'pipe',
      },
      {
        k: 'tube',
        pts: [
          [2.7, 0.16, -7],
          [2.7, 0.3, -8],
          [1.7, 0.7, -9.6],
          [-2, 0.7, -11.4],
          [-3, 0.4, -13.2],
          [-3, 0.2, -14.2],
        ],
        exit: 7,
        look: 'pipe',
      },
    ],
    blocks: [
      [-1.35, -7.2, 1.5, 0.4],
      [1.35, -7.2, 1.5, 0.4],
    ],
    movers: [{ k: 'slide', at: [-2.7, -5.4], by: [0.8, 0], w: 1.2, d: 0.36, speed: 1.6, look: 'gate' }],
  },
  {
    name: 'Breaker jump',
    hint: 'Full speed over the ramp, or sneak past the turnstile.',
    par: 3,
    cup: [0, -18.6],
    pearl: [1.6, -13.2],
    out: [rect(-4.6, 2.2, 0, -21.4, 1.2)],
    open: [[2.2, -10.4, 0.6, 3.8]],
    rise: (x, z) => {
      const u = (-z - 5.4) / 3
      return u > 0 && u < 1.25 ? 0.85 * u * u * ease((x + 1.6) / 0.5) : 0
    },
    zones: [{ k: 'void', box: [0.3, -10.3, 3.8, 3.7] }],
    movers: [{ k: 'spin', at: [-3.1, -10.3], len: 2.3, speed: 1.1 }],
  },
  {
    name: 'Chain drive',
    hint: 'The belts drag you sideways. Let them.',
    par: 3,
    cup: [0, -19.6],
    pearl: [3.4, -13],
    out: [rect(-4, 4, 0, -21.8, 1.2)],
    zones: [
      { k: 'belt', box: [0, -6.4, 8, 2], dir: [3, 0] },
      { k: 'belt', box: [0, -10.4, 8, 2], dir: [-3, 0] },
    ],
    movers: [{ k: 'spin', at: [0, -15], len: 4.6, speed: 0.9 }],
  },
  {
    name: 'Top of the light',
    hint: 'The cup sits on the summit. Too soft rolls back, too hard flies over.',
    par: 4,
    cup: [0, -14.4],
    pearl: [0, -19],
    out: [
      [
        [-2, 0],
        [2, 0],
        [2, -7.6, 0.6],
        ...ringPts(0, -14.4, 5.6, 0.75, Math.PI * 2 - 0.75, 26),
        [-2, -7.6, 0.6],
      ],
    ],
    rise: (x, z) => 1.05 * ease((4.7 - Math.hypot(x, z + 14.4)) / 2.9),
  },
]
const garden: Plan[] = [
  {
    name: 'Pearl bowl',
    hint: 'Everything rolls to the middle. Almost.',
    par: 2,
    cup: [0, -11.5],
    pearl: [-4, -13.6],
    out: [
      [
        [-1.8, 0],
        [1.8, 0],
        [1.8, -6, 0.6],
        ...ringPts(0, -11.5, 5.2, 0.42, Math.PI * 2 - 0.42, 28),
        [-1.8, -6, 0.6],
      ],
    ],
    rise: (x, z) => bowl(x, z, 0, -11.5, 5.2, 0.95) * ease((-z - 3.4) / 3.2),
  },
  {
    name: 'Jelly pinball',
    hint: 'The jellies kick back. Find a gap or use them.',
    par: 3,
    cup: [0, -18.6],
    pearl: [3, -16.2],
    out: [rect(-3.6, 3.6, 0, -20.8, 1.6)],
    posts: [
      { at: [-1.4, -6.4], r: 0.5, kick: 5 },
      { at: [1.7, -7.6], r: 0.5, kick: 5 },
      { at: [0.1, -10], r: 0.62, kick: 5.5 },
      { at: [-2.2, -11.6], r: 0.5, kick: 5 },
      { at: [2.2, -12.4], r: 0.5, kick: 5 },
      { at: [-0.8, -14.4], r: 0.5, kick: 5 },
    ],
  },
  {
    name: 'Bubble lift',
    hint: 'Stop on the vent. The next bubble carries you up.',
    par: 3,
    cup: [1.4, -16.8],
    pearl: [-2.3, -1.2],
    out: [rect(-3, 3, 0, -8.8, 1), rect(-3.4, 3.4, -9.5, -19.4, 1.4)],
    rise: (_, z) => (z < -9.1 ? 1.35 : 0),
    zones: [
      { k: 'jet', disc: [-1.3, -7, 0.85], dir: [0, -4.4], lift: 9 },
      { k: 'jet', disc: [1.5, -7, 0.85], dir: [0, -6.6], lift: 9.4 },
      { k: 'sand', disc: [-1.6, -13.4, 0.9] },
    ],
  },
  {
    name: 'The current',
    hint: 'Drop into the stream and let it carry you.',
    par: 3,
    cup: [-3.4, -16.9],
    pearl: [3.4, -18],
    out: [rect(-4, 4, 0, -20.6, 1.4)],
    zones: [
      { k: 'belt', box: [3.1, -7.2, 1.7, 5.2], dir: [0, -3.4] },
      { k: 'belt', box: [0, -10.6, 8, 1.6], dir: [-3.4, 0] },
      { k: 'belt', box: [-3.1, -12.8, 1.7, 6], dir: [0, -3.4] },
    ],
    blocks: [
      [-0.95, -7.2, 6.1, 0.5],
      [0.95, -13.6, 6.1, 0.5],
    ],
  },
  {
    name: 'Clam shuffle',
    hint: 'Clams snap shut in turns. Watch the rhythm.',
    par: 3,
    cup: [0, -18.2],
    pearl: [-2.4, -13],
    out: [rect(-3, 3, 0, -20.2, 1.2)],
    movers: [-7, -11, -15].flatMap((z, r) =>
      [-2, 0, 2].map((x, i): Mover => ({
        k: 'clam',
        at: [x, z],
        w: 1.8,
        d: 0.7,
        speed: 1.15,
        phase: (i + r) * 2.1,
      })),
    ),
  },
  {
    name: 'Twin tunnels',
    hint: 'Take a glass slide, or brave the bare bridge.',
    par: 3,
    cup: [0, -20.6],
    pearl: [0, -12],
    out: [
      [
        [-3.2, 0],
        [3.2, 0],
        [3.2, -7.4, 1],
        [0.55, -7.8, 0.2],
        [0.55, -16, 0.2],
        [3.2, -16.4, 1],
        [3.2, -23.4, 1.4],
        [-3.2, -23.4, 1.4],
        [-3.2, -16.4, 1],
        [-0.55, -16, 0.2],
        [-0.55, -7.8, 0.2],
        [-3.2, -7.4, 1],
      ],
    ],
    open: [[0, -11.9, 1.6, 7.9]],
    tracks: [
      {
        k: 'tube',
        pts: [
          [-2.1, 0.16, -6.2],
          [-2.1, 0.4, -7.4],
          [-3.4, 1.7, -9.4],
          [-4.8, 2.2, -11.6],
          [-3.4, 1.8, -13.8],
          [-1.9, 0.6, -15.6],
          [-1.8, 0.2, -17.2],
        ],
        exit: 3.6,
        look: 'glass',
      },
      {
        k: 'tube',
        pts: [
          [2.1, 0.16, -6.2],
          [2.1, 0.4, -7.4],
          [3.4, 1.5, -9.2],
          [4.8, 1.2, -12],
          [3.6, 0.8, -14.4],
          [2.1, 0.4, -15.8],
          [2, 0.2, -17.2],
        ],
        exit: 6.5,
        look: 'glass',
      },
    ],
  },
  {
    name: 'Slick reef',
    hint: 'Wet glass has no grip. A soft touch goes a long way.',
    par: 3,
    cup: [6.2, -15],
    pearl: [-1.5, -11.9],
    out: [
      [
        [-2, 0],
        [2, 0],
        [2, -8.6, 0.8],
        [8.4, -12.6, 1.4],
        [8.4, -17.6, 1.4],
        [3, -17.6, 1.4],
        [-2, -13.4, 2],
      ],
    ],
    zones: [{ k: 'slick', box: [3, -12, 12, 9.4] }],
    posts: [{ at: [2.6, -13.2], r: 0.4 }],
  },
  {
    name: 'Whirlpool',
    hint: 'Enter with the spin and spiral into the middle.',
    par: 3,
    cup: [0, -11.8],
    pearl: [3.9, -14.4],
    out: [
      [
        [-1.8, 0],
        [1.8, 0],
        [1.8, -6, 0.6],
        ...ringPts(0, -11.8, 5.4, 0.41, Math.PI * 2 - 0.41, 28),
        [-1.8, -6, 0.6],
      ],
    ],
    rise: (x, z) => bowl(x, z, 0, -11.8, 5.4, 0.75) * ease((-z - 3.4) / 3.2),
    movers: [{ k: 'disc', at: [0, -11.8], r: 4.2, speed: 1 }],
  },
  {
    name: 'The great glass loop',
    hint: 'Loop, ramp, splash zone. Keep your nerve.',
    par: 4,
    cup: [0, -23.6],
    pearl: [1.7, -13.2],
    out: [rect(-4, 2.4, 0, -26.4, 1.4)],
    open: [
      [2.4, -17.2, 0.6, 3.6],
      [-4, -17.2, 0.6, 3.6],
    ],
    rise: (x, z) => {
      const u = (-z - 12.6) / 2.8
      return u > 0 && u < 1.25 ? 0.7 * u * u * ease((x + 2.3) / 0.5) : 0
    },
    zones: [
      { k: 'boost', box: [-0.4, -5.6, 1.5, 2.6], dir: [0, -18] },
      { k: 'void', box: [0.05, -17.2, 4.7, 3.6] },
    ],
    blocks: [
      [-1.55, -8.2, 1.3, 0.5],
      [1.25, -8.2, 2.3, 0.5],
    ],
    tracks: [{ k: 'loop', at: [-0.4, -8.2], r: 1.4, shift: 1.2, run: 1 }],
  },
]
export const plans = [...harbour, ...lighthouse, ...garden]
