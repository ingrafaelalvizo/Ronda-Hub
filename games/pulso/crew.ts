// Workers, the cat, trucks and small emote pictures.
import { Px, type Sheet, ramp, sheet } from '../common/pixel'
import { INK, blue, cream, crewRamps, kraft, lemon } from './art'

type R = readonly string[]
const { skin, gold, steel, red, pink, paper, mint, wood } = ramp
export const CW = 22,
  CH = 28 // worker frame. Feet touch y = 26
// Frame ranges inside each facing. Facings are front, side and back.
export const poses = {
  idle: [0, 4],
  walk: [4, 6],
  hold: [10, 2],
  haul: [12, 6],
  build: [18, 4],
  kick: [22, 3],
  wave: [25, 4],
  cheer: [29, 4],
  nap: [33, 2],
} as const
export type Pose = keyof typeof poses
const perFacing = 35
const hairs = ['#5b2f2a', '#2b2036', '#d99a4a', '#8c4a3a']
function body(p: Px, facing: number, pose: Pose, f: number, r: R, hair: string, tone: R) {
  const walk = pose === 'walk' || pose === 'haul',
    arms = pose === 'hold' || pose === 'haul',
    step = walk ? Math.sin((f / 6) * Math.PI * 2) : 0,
    lift = walk ? Math.abs(Math.cos((f / 6) * Math.PI * 2)) : 0
  let y = 26,
    lean = 0
  const breath = pose === 'idle' && (f === 1 || f === 2) ? 1 : 0
  if (pose === 'cheer') y -= [0, 3, 5, 2][f]
  if (pose === 'kick') lean = [0, -1, 1][f]
  const cx = 11 + lean,
    hip = y - 5 - Math.round(lift),
    top = hip - 6 + breath
  // Legs in dark overalls and chunky boots.
  const leg = (x: number, dy: number, dx = 0) =>
    p
      .box(x + dx, hip - 1, 3, 4 - dy, r[1])
      .box(x + dx, y - 2 - dy, facing === 1 ? 4 : 3, 2, '#3a2532')
      .box(x + dx, y - 2 - dy, facing === 1 ? 4 : 3, 1, '#6b4237')
  if (pose === 'nap')
    p.box(cx - 5, y - 3, 11, 3, r[1])
      .box(cx - 6, y - 2, 3, 2, '#3a2532')
      .box(cx + 4, y - 2, 3, 2, '#3a2532')
  else if (facing === 1) {
    leg(cx - 2, step < 0 ? 1 : 0, Math.round(-step * 3))
    if (pose === 'kick' && f)
      p.box(cx + 1, hip, f === 2 ? 8 : 3, 3, r[1]).box(cx + (f === 2 ? 8 : 3), hip - 1, 3, 4, '#6b4237')
    else leg(cx - 1, step > 0 ? 1 : 0, Math.round(step * 3))
  } else {
    leg(cx - 4, step > 0 ? 2 : 0)
    leg(cx + 1, step < 0 ? 2 : 0)
  }
  const low = pose === 'nap' ? 3 : 0,
    t = top + low
  // Torso: shirt under a bib.
  p.box(cx - 4, t, 8, 7, r[3])
    .box(cx - 4, t, 8, 1, r[4])
    .box(cx + 3, t + 1, 1, 6, r[2])
    .box(cx - 3, t + 3, 6, 4, r[1])
  if (facing === 0)
    p.box(cx - 2, t + 2, 4, 3, r[1])
      .box(cx - 3, t, 1, 3, r[1])
      .box(cx + 2, t, 1, 3, r[1])
      .dot(cx - 2, t + 3, gold[4])
      .dot(cx + 1, t + 3, gold[4])
  if (facing === 2) p.box(cx - 3, t, 1, 4, r[1]).box(cx + 2, t, 1, 4, r[1])
  // Head.
  const h = t - 8
  p.box(cx - 4, h, 9, 8, tone[3])
    .box(cx - 4, h + 7, 9, 1, tone[2])
    .box(cx - 5, h + 3, 1, 3, tone[3])
    .box(cx + 5, h + 3, 1, 3, tone[2])
  const shut = pose === 'nap' || (pose === 'idle' && f === 3)
  if (facing === 0) {
    p.box(cx - 5, h + 1, 1, 3, hair).box(cx + 5, h + 1, 1, 3, hair)
    p.box(cx - 2, h + 3 + (shut ? 1 : 0), 1, shut ? 1 : 2, INK).box(
      cx + 2,
      h + 3 + (shut ? 1 : 0),
      1,
      shut ? 1 : 2,
      INK,
    )
    p.dot(cx - 3, h + 5, '#ef9a83').dot(cx + 3, h + 5, '#ef9a83')
    if (pose === 'cheer' || pose === 'wave') p.box(cx - 1, h + 5, 3, 2, '#7a2f3a')
    else p.box(cx - 1, h + 6, 2, 1, tone[1])
  } else if (facing === 1) {
    p.box(cx - 5, h + 1, 4, 6, hair)
      .box(cx + 2, h + 3 + (shut ? 1 : 0), 1, shut ? 1 : 2, INK)
      .box(cx + 5, h + 4, 1, 2, tone[3])
      .dot(cx + 2, h + 5, '#ef9a83')
  } else p.box(cx - 5, h + 1, 11, 6, hair)
  // Cap with a lamp.
  p.box(cx - 5, h - 2, 11, 4, r[3])
    .box(cx - 4, h - 3, 9, 2, r[4])
    .box(cx - 3, h - 3, 4, 1, r[5])
    .box(cx - 5, h + 1, 11, 1, r[2])
  if (facing === 0) p.box(cx - 5, h + 2, 11, 1, r[1]).box(cx - 1, h - 1, 3, 2, gold[5])
  if (facing === 1) p.box(cx + 4, h + 1, 5, 1, r[1]).box(cx + 4, h - 1, 2, 2, gold[5])
  // Arms and tools.
  const hand = (x: number, yy: number) => p.box(x, yy, 2, 2, tone[4])
  if (arms) {
    p.box(cx - 6, t - 5, 2, 7, r[3]).box(cx + 5, t - 5, 2, 7, r[2])
    hand(cx - 6, t - 7)
    hand(cx + 5, t - 7)
  } else if (pose === 'build') {
    // Raise, swing, strike, settle.
    const a = [-2.3, -1.2, 0.35, 0][f],
      x = cx + 5,
      yy = t + 1
    p.line(x, yy, x + Math.cos(a) * 3, yy + Math.sin(a) * 3, r[3], 2)
    const hx = x + Math.cos(a) * 4,
      hy = yy + Math.sin(a) * 4
    p.line(hx, hy, hx + Math.cos(a) * 5, hy + Math.sin(a) * 5, wood[4], 1)
    const nx = hx + Math.cos(a) * 5,
      ny = hy + Math.sin(a) * 5
    p.box(nx - 1, ny - 2, 3, 5, steel[4]).box(nx - 1, ny - 2, 1, 5, steel[5])
    hand(hx, hy)
    p.box(cx - 6, t + 1, 2, 4, r[3])
    hand(cx - 6, t + 5)
  } else if (pose === 'wave' || pose === 'cheer') {
    const w = f % 2
    p.box(cx + 5, t - 4, 2, 6, r[3])
    hand(cx + 5 + w, t - 6)
    if (pose === 'cheer') {
      p.box(cx - 6, t - 4, 2, 6, r[3])
      hand(cx - 6 - w, t - 6)
    } else {
      p.box(cx - 6, t + 1, 2, 4, r[3])
      hand(cx - 6, t + 5)
    }
  } else if (facing === 1) {
    const s = Math.round(step * 2)
    p.box(cx - 1 + s, t + 1, 3, 4, r[2])
    hand(cx + s, t + 5)
  } else {
    const s = Math.round(step)
    p.box(cx - 6, t + 1 + breath, 2, 4 + s, r[3]).box(cx + 5, t + 1 + breath, 2, 4 - s, r[2])
    hand(cx - 6, t + 5 + breath + s)
    hand(cx + 5, t + 5 + breath - s)
  }
}
const crews = new Map<number, Sheet>()
export function worker(slot: number) {
  let s = crews.get(slot)
  if (!s) {
    const r = crewRamps[slot % 4],
      tone = [
        skin,
        ['#3a1c22', '#5e3430', '#8a5240', '#a86b4c', '#c98a60', '#e8b184'],
        skin,
        ['#4d2432', '#8a4a3c', '#b8764f', '#cf9164', '#e8b487', '#f7d4ae'],
      ][slot % 4]
    s = sheet(
      CW,
      CH,
      perFacing * 3,
      (p, i) => {
        const facing = Math.floor(i / perFacing),
          n = i % perFacing
        const pose = (Object.keys(poses) as Pose[]).find(
          (k) => n >= poses[k][0] && n < poses[k][0] + poses[k][1],
        )!
        body(p, facing, pose, n - poses[pose][0], r, hairs[slot % 4], tone)
      },
      INK,
    )
    crews.set(slot, s)
  }
  return s
}
export const frameOf = (facing: number, pose: Pose, t: number) =>
  facing * perFacing + poses[pose][0] + (Math.floor(t) % poses[pose][1])

const once = <T>(make: () => T) => {
  let v: T | undefined
  return () => (v ??= make())
}
// Cat frames: 0-1 asleep, 2-5 walking, 6-7 sitting.
export const catSheet = once(() =>
  sheet(
    22,
    18,
    8,
    (p, f) => {
      const o = ['#5e2c28', '#a5512e', '#d97f3a', '#f2a94f', '#ffd38a'],
        ears = (x: number, y: number) =>
          p
            .box(x, y, 2, 2, o[2])
            .box(x + 5, y, 2, 2, o[2])
            .dot(x + 1, y + 1, pink[4])
            .dot(x + 5, y + 1, pink[4])
      if (f < 2) {
        p.oval(10, 12 - f * 0.4, 7, 4 + f * 0.4, o[2])
          .oval(9, 11, 5, 2, o[3])
          .box(6, 9, 1, 3, o[1])
          .box(9, 8, 1, 3, o[1])
          .box(12, 8, 1, 3, o[1])
        p.box(13, 9, 6, 5, o[3]).box(12, 14, 7, 2, o[4]).line(5, 15, 13, 16, o[2], 2)
        ears(13, 7)
        p.box(14, 12, 2, 1, INK).box(17, 12, 1, 1, INK)
        return
      }
      if (f > 5) {
        p.box(7, 8, 7, 8, o[2])
          .box(8, 9, 4, 7, o[4])
          .box(7, 9, 1, 4, o[1])
          .box(13, 10, 1, 4, o[1])
          .box(8, 3, 8, 6, o[3])
        ears(8, 1)
        p.box(10, 5, 1, 2, INK)
          .box(14, 5, 1, 2, INK)
          .dot(12, 7, pink[3])
          .line(6, 15, 3, f === 6 ? 12 : 10, o[2], 2)
        return
      }
      const s = Math.sin(((f - 2) / 4) * Math.PI * 2)
      p.box(5, 7, 10, 5, o[2])
        .box(5, 7, 10, 1, o[3])
        .box(7, 7, 1, 3, o[1])
        .box(10, 7, 1, 3, o[1])
        .box(13, 4, 6, 5, o[3])
      ears(13, 2)
      p.dot(17, 6, INK)
        .dot(19, 7, pink[3])
        .line(5, 8, 2, 4 + s, o[2], 2)
      for (const [x, k] of [
        [5, 1],
        [7, -1],
        [11, -1],
        [13, 1],
      ])
        p.box(x + s * k, 12, 2, 4, o[k > 0 ? 2 : 1]).box(x + s * k, 15, 2, 1, o[4])
    },
    INK,
  ),
)
// Seen from a high three-quarter view, cab on the right.
export const truckSheet = once(() =>
  sheet(
    92,
    52,
    4,
    (p, f) => {
      const r = [red, blue, ramp.leaf, lemon][f]
      p.box(4, 44, 84, 3, '#00000055')
      for (const x of [10, 22, 66]) p.oval(x + 5, 44, 5, 5, '#120e1e').oval(x + 5, 44, 2, 2, steel[3])
      // Cargo box with an open rear on the left.
      p.box(3, 8, 56, 35, cream[3])
        .box(3, 4, 56, 12, cream[5])
        .box(3, 4, 56, 1, '#ffffff')
        .box(3, 16, 56, 1, cream[1])
        .box(3, 38, 56, 5, r[2])
        .box(3, 38, 56, 1, r[4])
      for (let x = 10; x < 58; x += 8) p.box(x, 5, 1, 10, cream[4]).box(x, 18, 1, 19, cream[2])
      p.box(24, 22, 20, 12, r[3])
        .box(24, 22, 20, 1, r[5])
        .box(24, 33, 20, 1, r[1])
        .box(33, 22, 2, 12, r[5])
        .box(29, 25, 3, 3, r[5])
        .box(36, 25, 3, 3, r[5])
      p.box(2, 10, 5, 31, '#171226').box(3, 12, 3, 27, '#2c2440')
      // Cab.
      p.box(59, 34, 4, 8, steel[1])
        .box(62, 14, 22, 27, r[3])
        .box(62, 10, 20, 9, r[4])
        .box(62, 10, 20, 1, r[5])
        .box(80, 20, 5, 21, r[2])
      p.box(66, 20, 11, 9, '#7ec8dc')
        .box(66, 20, 11, 2, '#d3f4f2')
        .box(79, 19, 4, 9, '#5aa3c2')
        .box(66, 31, 12, 1, r[1])
        .box(74, 32, 3, 1, r[5])
      p.box(83, 32, 4, 3, gold[5]).box(83, 36, 5, 5, steel[2]).box(62, 38, 22, 3, r[1])
      p.oval(71, 44, 5, 5, '#120e1e').oval(71, 44, 2, 2, steel[3])
    },
    INK,
  ),
)
// Emotes, 11 by 11: wave, heart, laugh, alert, question, tune.
export const emotes = once(() =>
  sheet(17, 17, 6, (p, f) => {
    p.box(1, 0, 15, 13, INK)
      .box(0, 1, 17, 11, INK)
      .box(1, 1, 15, 11, paper[5])
      .box(7, 13, 4, 2, INK)
      .box(8, 11, 2, 3, paper[5])
    if (f === 0)
      p.box(6, 5, 5, 5, skin[3])
        .box(6, 2, 1, 4, skin[3])
        .box(8, 2, 1, 4, skin[3])
        .box(10, 3, 1, 3, skin[3])
        .box(4, 5, 2, 2, skin[3])
        .dot(12, 2, blue[2])
        .dot(13, 4, blue[2])
    if (f === 1)
      p.map(4, 3, ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'], { '#': red[3] }).dot(
        5,
        4,
        red[5],
      )
    if (f === 2)
      p.box(4, 2, 9, 9, gold[4])
        .box(5, 4, 2, 1, INK)
        .box(10, 4, 2, 1, INK)
        .box(5, 7, 7, 3, red[1])
        .box(5, 7, 7, 1, paper[5])
    if (f === 3) p.box(7, 2, 3, 5, red[3]).box(7, 9, 3, 2, red[3])
    if (f === 4)
      p.box(6, 2, 5, 2, blue[2]).box(9, 3, 2, 3, blue[2]).box(7, 5, 3, 2, blue[2]).box(7, 9, 2, 2, blue[2])
    if (f === 5)
      p.box(7, 2, 5, 2, ramp.purple[2])
        .box(7, 2, 1, 7, ramp.purple[2])
        .box(11, 2, 1, 6, ramp.purple[2])
        .box(5, 8, 3, 3, ramp.purple[2])
        .box(9, 7, 3, 3, ramp.purple[2])
  }),
)
export const crate = once(() =>
  sheet(24, 34, 3, (p, f) => {
    // Stacked crates, barrels and a potted palm for the blocked tiles.
    p.g.translate(2, 13)
    if (f === 0) {
      p.box(0, -11, 20, 31, INK)
        .box(1, -10, 18, 9, wood[4])
        .box(1, -10, 18, 1, wood[5])
        .box(1, -1, 18, 20, wood[3])
      p.box(1, -1, 18, 2, wood[1])
        .box(1, 8, 18, 1, wood[1])
        .box(1, 17, 18, 2, wood[2])
        .line(3, 2, 16, 16, wood[2], 2)
        .box(1, 0, 2, 18, wood[4])
        .box(17, 0, 2, 18, wood[2])
      for (let x = 4; x < 18; x += 5) p.box(x, -9, 1, 7, wood[3])
    } else if (f === 1) {
      p.box(1, -8, 18, 27, INK)
        .oval(10, -5, 8, 4, blue[4])
        .oval(10, -5, 6, 2, blue[2])
        .box(2, -4, 16, 21, blue[3])
        .oval(10, 15, 8, 3, blue[3])
      p.oval(10, -5, 8, 4, blue[4])
        .oval(10, -5, 6, 2, blue[2])
        .box(2, 2, 16, 2, blue[1])
        .box(2, 11, 16, 2, blue[1])
        .box(4, -1, 2, 17, blue[5])
        .box(15, -1, 3, 17, blue[2])
    } else {
      p.box(4, 6, 12, 13, INK).box(5, 7, 10, 11, kraft[3]).box(5, 7, 10, 2, kraft[4])
      for (const [x, y] of [
        [-6, -4],
        [6, -5],
        [-3, -9],
        [4, -10],
        [0, -12],
        [-7, 1],
        [7, 0],
      ])
        p.line(10, 7, 10 + x, 7 + y, ramp.leaf[1], 2).line(
          10,
          6,
          10 + x,
          6 + y,
          ramp.leaf[3 + ((x + 9) % 2)],
          2,
        )
    }
  }),
)
export const bellSheet = once(() =>
  sheet(
    16,
    18,
    3,
    (p, f) => {
      const s = [0, -2, 2][f]
      p.box(7, 0, 2, 4, steel[3])
        .box(4 + s, 4, 8, 3, gold[4])
        .box(3 + s, 7, 10, 5, gold[3])
        .box(2 + s, 12, 12, 2, gold[4])
        .box(4 + s, 5, 2, 7, gold[5])
        .box(11 + s, 6, 2, 6, gold[2])
        .box(7 + s * 1.5, 14, 2, 2, mint[1])
    },
    INK,
  ),
)
