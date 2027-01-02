// Whole body poses away from the feet: sitting, kneeling, falling, lying. Each one is a flat list of numbers (joint turns
// plus targets for hands and feet), so clips blend any two of them and the limbs are solved afterwards with exact contacts.
// Units are metres for a person of 1.8 m, feet at the origin, facing -z.
import * as T from 'three'
import { body, type P3 } from './rig'

type Pair = [P3, P3] // left, right
export type Spec = {
  hips: P3
  turn: P3 // pitch of the pelvis (negative leans forward), then spin around the spine, then side tilt
  waist: P3
  chest: P3
  head: P3
  feet: Pair // ankles
  tip: [number, number] // pitch of the soles
  toe: [number, number] // yaw of the soles, outward is positive
  free: [number, number] // 1: the foot hangs from the shin, 0: the sole obeys tip and toe
  knees: Pair // where the knees point
  hands: Pair // palms
  elbows: Pair
  palms: Pair // way the palm faces, zero for a hand that follows the arm
  points: Pair // way the fingers point
  curl: [number, number]
  look: number // how freely the head follows things
  shut: number // eyelids
  cushion: number // how much the height of the seat matters
}
const order = [
  'hips',
  'turn',
  'waist',
  'chest',
  'head',
  'feet',
  'tip',
  'toe',
  'free',
  'knees',
  'hands',
  'elbows',
  'palms',
  'points',
  'curl',
  'look',
  'shut',
  'cushion',
] as const
const flat = (s: Spec) => order.flatMap((k) => [s[k]].flat(2)) as number[]
// Offsets into the list.
export const O = {
  hips: 0,
  turn: 3,
  waist: 6,
  chest: 9,
  head: 12,
  feet: 15,
  tip: 21,
  toe: 23,
  free: 25,
  knees: 27,
  hands: 33,
  elbows: 39,
  palms: 45,
  points: 51,
  curl: 57,
  look: 59,
  shut: 60,
  cushion: 61,
} as const
export const size = 62
export type Stance = Float32Array

// Where a spot on the trunk ends up in a pose.
type Spot = ['hips' | 'waist' | 'chest', P3]
function spot(s: Spec, [part, at]: Spot): P3 {
  const turn = new T.Quaternion().setFromEuler(new T.Euler(...s.turn, 'XYZ')),
    p = new T.Vector3(...s.hips),
    next = (up: number, by: P3) => {
      p.add(new T.Vector3(0, up, 0).applyQuaternion(turn))
      turn.multiply(new T.Quaternion().setFromEuler(new T.Euler(...by, 'XYZ')))
    }
  if (part !== 'hips') next(body.waist - body.hip, s.waist)
  if (part === 'chest') next(body.chest - body.waist, s.chest)
  return p.add(new T.Vector3(...at).applyQuaternion(turn)).toArray() as P3
}
const spec = (base: Spec, o: Partial<Spec> & { onL?: Spot; onR?: Spot }): Spec => {
  const { onL, onR, ...rest } = o,
    s = { ...base, ...rest }
  s.hands = [onL ? spot(s, onL) : s.hands[0], onR ? spot(s, onR) : s.hands[1]]
  return s
}
const zero: P3 = [0, 0, 0],
  down: P3 = [0, -1, 0]
const stand: Spec = {
  hips: [0, 0.915, 0],
  turn: zero,
  waist: zero,
  chest: zero,
  head: zero,
  feet: [
    [-0.115, 0.09, 0.03],
    [0.115, 0.09, -0.03],
  ],
  tip: [0, 0],
  toe: [0.15, 0.15],
  free: [0, 0],
  knees: [
    [-0.16, 0, -1],
    [0.16, 0, -1],
  ],
  hands: [
    [-0.26, 0.76, -0.05],
    [0.26, 0.76, -0.05],
  ],
  elbows: [
    [-0.35, -0.15, 1],
    [0.35, -0.15, 1],
  ],
  palms: [zero, zero],
  points: [zero, zero],
  curl: [0.5, 0.5],
  look: 1,
  shut: 0,
  cushion: 0,
}
// ---- Sitting ---- The origin is the seat, the feet stand in front of it.
const ahead = -0.4
const before = spec(stand, {
  hips: [0, 0.915, ahead + 0.02],
  feet: [
    [-0.13, 0.09, ahead - 0.03],
    [0.13, 0.09, ahead - 0.01],
  ],
  hands: [
    [-0.26, 0.76, ahead - 0.04],
    [0.26, 0.76, ahead - 0.04],
  ],
})
const dip = spec(before, {
  hips: [0, 0.74, -0.16],
  turn: [-0.5, 0, 0],
  waist: [-0.24, 0, 0],
  chest: [-0.14, 0, 0],
  head: [0.35, 0, 0],
  hands: [
    [-0.2, 0.62, -0.42],
    [0.2, 0.62, -0.42],
  ],
  palms: [down, down],
  points: [
    [0.3, -0.3, -1],
    [-0.3, -0.3, -1],
  ],
  elbows: [
    [-0.9, 0, 0.6],
    [0.9, 0, 0.6],
  ],
  cushion: 0.45,
})
const bench = spec(before, {
  hips: [0, 0.562, 0.05],
  turn: [0.12, 0, 0],
  waist: [-0.1, 0, 0],
  chest: [-0.07, 0, 0],
  head: [0.03, 0, 0],
  feet: [
    [-0.16, 0.09, ahead - 0.03],
    [0.15, 0.09, ahead + 0.03],
  ],
  toe: [0.25, 0.22],
  knees: [
    [-0.28, 0.5, -1],
    [0.26, 0.5, -1],
  ],
  hands: [
    [-0.155, 0.665, -0.21],
    [0.155, 0.665, -0.24],
  ],
  palms: [
    [0.15, -1, 0],
    [-0.15, -1, 0],
  ],
  points: [
    [0.35, -0.12, -1],
    [-0.35, -0.12, -1],
  ],
  elbows: [
    [-0.8, -0.2, 0.7],
    [0.8, -0.2, 0.7],
  ],
  curl: [0.25, 0.25],
  cushion: 1,
})
// Elbows on the knees, hands together.
const benchLean = spec(bench, {
  turn: [-0.2, 0, 0],
  waist: [-0.42, 0, 0],
  chest: [-0.3, 0, 0],
  head: [0.5, 0, 0],
  hands: [
    [-0.035, 0.53, -0.56],
    [0.04, 0.55, -0.55],
  ],
  palms: [
    [1, 0.1, 0.2],
    [-1, 0.1, 0.2],
  ],
  points: [
    [0.35, -0.5, -0.8],
    [-0.35, -0.5, -0.8],
  ],
  elbows: [
    [-0.7, -0.8, 0.2],
    [0.7, -0.8, 0.2],
  ],
  curl: [0.55, 0.55],
})
// Leaning back, one leg stretched, hands in the lap.
const benchBack = spec(bench, {
  hips: [0, 0.555, -0.03],
  turn: [0.34, 0.06, 0],
  waist: [-0.12, 0.05, 0],
  chest: [-0.1, 0.04, 0],
  head: [-0.1, 0, 0],
  feet: [
    [-0.15, 0.09, ahead - 0.27],
    [0.17, 0.09, ahead - 0.02],
  ],
  tip: [0.2, 0],
  onL: ['hips', [-0.07, 0.12, -0.2]],
  onR: ['hips', [0.1, 0.1, -0.24]],
  palms: [
    [0.3, -0.8, 0.5],
    [-0.1, -1, 0.1],
  ],
  points: [
    [1, -0.2, -0.5],
    [-0.5, -0.1, -1],
  ],
})
// ---- On the floor ----
const squat = spec(stand, {
  hips: [0, 0.42, 0.06],
  turn: [-0.42, 0, 0],
  waist: [-0.3, 0, 0],
  chest: [-0.16, 0, 0],
  head: [0.4, 0, 0],
  feet: [
    [-0.13, 0.09, -0.16],
    [0.14, 0.13, 0.02],
  ],
  tip: [0, -0.42],
  knees: [
    [-0.35, 0.3, -1],
    [0.4, 0.2, -1],
  ],
  hands: [
    [-0.34, 0.14, 0.2],
    [0.18, 0.5, -0.38],
  ],
  palms: [down, zero],
  points: [[-0.5, -0.1, 0.8], zero],
  curl: [0.05, 0.4],
})
const floor = spec(stand, {
  hips: [0, 0.115, 0.13],
  turn: [0.3, 0.1, 0],
  waist: [-0.24, 0, 0],
  chest: [-0.24, 0, 0],
  head: [0.08, 0, 0],
  feet: [
    [0.06, 0.075, -0.3],
    [0.17, 0.09, -0.35],
  ],
  tip: [0.1, 0],
  toe: [0.9, 0.2],
  free: [0.8, 0],
  knees: [
    [-1, 0.35, -0.3],
    [0.25, 1, -0.2],
  ],
  hands: [
    [-0.31, 0.03, 0.27],
    [0.14, 0.43, -0.42],
  ],
  elbows: [
    [-0.6, -0.1, 0.8],
    [0.8, 0.1, 0.3],
  ],
  palms: [down, [-0.2, -0.7, 0.3]],
  points: [
    [-0.5, 0, 0.8],
    [-0.35, -0.75, -0.6],
  ],
  curl: [0.05, 0.45],
})
const floorCross = spec(floor, {
  hips: [0, 0.115, 0.1],
  turn: [0.08, 0, 0],
  waist: [-0.16, 0, 0],
  chest: [-0.14, 0, 0],
  head: [0.06, 0, 0],
  feet: [
    [0.13, 0.075, -0.25],
    [-0.13, 0.085, -0.3],
  ],
  free: [0.9, 0.9],
  knees: [
    [-1, 0.3, -0.35],
    [1, 0.3, -0.35],
  ],
  hands: [
    [-0.26, 0.3, -0.24],
    [0.26, 0.3, -0.24],
  ],
  elbows: [
    [-0.8, -0.3, 0.6],
    [0.8, -0.3, 0.6],
  ],
  palms: [
    [0.1, -1, -0.1],
    [-0.1, -1, -0.1],
  ],
  points: [
    [0.1, -0.35, -1],
    [-0.1, -0.35, -1],
  ],
  curl: [0.35, 0.35],
})
const floorBack = spec(floor, {
  turn: [0.55, 0, 0],
  waist: [-0.14, 0, 0],
  chest: [-0.12, 0, 0],
  head: [-0.14, 0, 0],
  feet: [
    [-0.1, 0.075, -0.66],
    [0.15, 0.09, -0.4],
  ],
  tip: [0.55, 0],
  toe: [0.3, 0.2],
  free: [0, 0],
  knees: [
    [-0.3, 1, -0.2],
    [0.2, 1, -0.2],
  ],
  hands: [
    [-0.29, 0.03, 0.42],
    [0.3, 0.03, 0.42],
  ],
  elbows: [
    [-0.5, 0, 1],
    [0.5, 0, 1],
  ],
  palms: [down, down],
  points: [
    [-0.6, 0, 0.7],
    [0.6, 0, 0.7],
  ],
  curl: [0.05, 0.05],
})
// ---- Helping ---- One knee down, both hands on the friend.
const kneel = spec(stand, {
  hips: [0.02, 0.5, 0.1],
  turn: [-0.3, 0, 0],
  waist: [-0.3, 0, 0],
  chest: [-0.24, 0, 0],
  head: [0.1, 0, 0],
  feet: [
    [-0.16, 0.09, -0.24],
    [0.12, 0.12, 0.5],
  ],
  tip: [0, -1.25],
  toe: [0.15, 0],
  knees: [
    [-0.25, 0.3, -1],
    [0.15, -1, -0.8],
  ],
  hands: [
    [-0.1, 0.4, -0.6],
    [0.14, 0.38, -0.58],
  ],
  elbows: [
    [-0.8, -0.3, 0.4],
    [0.8, -0.3, 0.4],
  ],
  palms: [
    [0.25, -1, -0.1],
    [-0.25, -1, -0.1],
  ],
  points: [
    [0.3, -0.25, -1],
    [-0.3, -0.25, -1],
  ],
  curl: [0.25, 0.25],
  look: 0.3,
})
// Reaching for something on the floor.
const low = spec(stand, {
  hips: [0, 0.47, 0.13],
  turn: [-0.62, 0.12, 0],
  waist: [-0.4, 0.1, 0],
  chest: [-0.26, 0.12, 0],
  head: [0.35, 0, 0],
  feet: [
    [-0.14, 0.09, -0.16],
    [0.13, 0.15, 0.2],
  ],
  tip: [0, -0.6],
  knees: [
    [-0.3, 0.3, -1],
    [0.4, 0.1, -1],
  ],
  hands: [
    [-0.17, 0.5, -0.38],
    [0.12, 0.1, -0.5],
  ],
  elbows: [
    [-0.9, 0.1, 0.4],
    [0.7, 0.1, 0.5],
  ],
  palms: [
    [0, -1, 0],
    [0, -1, 0.1],
  ],
  points: [
    [0.5, -0.2, -1],
    [-0.2, -0.3, -1],
  ],
  curl: [0.35, 0.6],
  look: 0.2,
})
// ---- Shot down ----
const wound: Spot = ['waist', [0.05, 0.06, -0.17]],
  press: P3 = [-0.2, 0, 1],
  across: P3 = [-1, 0.15, 0]
const flinch = spec(stand, {
  hips: [0.01, 0.84, 0.05],
  turn: [-0.14, -0.1, 0.05],
  waist: [-0.24, 0, 0],
  chest: [-0.22, -0.1, 0],
  head: [-0.16, 0, 0],
  feet: [
    [-0.13, 0.09, -0.08],
    [0.13, 0.09, 0.12],
  ],
  hands: [[-0.34, 0.88, -0.22], zero],
  onR: wound,
  palms: [zero, press],
  points: [zero, across],
  elbows: [
    [-0.9, -0.1, 0.5],
    [0.9, -0.3, 0.3],
  ],
  look: 0,
})
const buckle = spec(flinch, {
  hips: [0.02, 0.6, 0.1],
  turn: [-0.3, -0.06, 0.05],
  waist: [-0.28, 0, 0.04],
  chest: [-0.24, 0, 0.04],
  head: [-0.2, 0, 0.1],
  feet: [
    [-0.14, 0.11, 0.2],
    [0.13, 0.12, 0.42],
  ],
  tip: [-0.5, -1.05],
  knees: [
    [-0.25, -0.2, -1],
    [0.25, -0.6, -1],
  ],
  hands: [[-0.4, 0.55, -0.38], zero],
  onR: wound,
})
const knees = spec(buckle, {
  hips: [-0.02, 0.4, 0.2],
  turn: [-0.5, -0.1, 0.12],
  waist: [-0.24, 0, 0.06],
  feet: [
    [-0.13, 0.09, 0.56],
    [0.14, 0.09, 0.6],
  ],
  tip: [-1.35, -1.35],
  toe: [0, 0],
  knees: [
    [0.14, -1, -0.7],
    [0.3, -1, -0.7],
  ],
  hands: [[-0.34, 0.1, -0.45], zero],
  onR: wound,
  palms: [down, press],
  points: [[-0.3, 0, -1], across],
  curl: [0.1, 0.4],
})
const tipping = spec(knees, {
  hips: [-0.06, 0.24, 0.18],
  turn: [-0.95, -0.7, 0.1],
  waist: [-0.1, -0.05, -0.14],
  chest: [-0.05, 0, -0.18],
  head: [0.1, 0.1, -0.1],
  feet: [
    [0.06, 0.08, 0.72],
    [0.2, 0.1, 0.72],
  ],
  free: [0.6, 0.5],
  knees: [
    [0.6, -0.7, -0.5],
    [0.9, 0.3, -0.5],
  ],
  hands: [[-0.2, 0.04, -0.56], zero],
  onR: wound,
})
// On the left hip and forearm, one hand on the wound.
const prop = spec(tipping, {
  hips: [-0.02, 0.135, 0.16],
  turn: [-1.28, -1.02, 0],
  waist: [0.04, 0.05, -0.34],
  chest: [0.08, 0.05, -0.36],
  head: [0.1, 0.5, -0.12],
  feet: [
    [0.14, 0.065, 0.82],
    [0.3, 0.075, 0.6],
  ],
  free: [1, 1],
  knees: [
    [1, 0.1, 0],
    [1, 0.5, -0.2],
  ],
  hands: [[-0.02, 0.035, -0.66], zero],
  onR: wound,
  elbows: [
    [-0.3, -1, 0.3],
    [0.5, 0.9, 0.5],
  ],
  palms: [down, [-0.95, 0.3, 0.1]],
  points: [
    [0.25, 0, -1],
    [0.1, -0.2, 1],
  ],
  curl: [0.15, 0.4],
  look: 0.35,
})
const plea = spec(prop, {
  waist: [0.04, 0.05, -0.42],
  chest: [0.06, 0.1, -0.44],
  head: [0.3, 0.4, -0.2],
  hands: [
    [-0.02, 0.035, -0.66],
    [0.22, 0.72, -0.62],
  ],
  elbows: [
    [-0.3, -1, 0.3],
    [0.8, -0.5, 0.4],
  ],
  palms: [down, [-0.3, 0.2, -1]],
  points: [
    [0.25, 0, -1],
    [0, 1, -0.3],
  ],
  curl: [0.15, 0.12],
})
// Flat on the belly for crawling. Motion moves the limbs from here.
const crawl = spec(prop, {
  hips: [0, 0.15, 0.14],
  turn: [-1.4, -0.5, 0],
  waist: [0.16, 0.05, -0.12],
  chest: [0.24, 0.05, -0.14],
  head: [0.5, 0.15, 0],
  feet: [
    [-0.06, 0.07, 0.94],
    [0.24, 0.08, 0.74],
  ],
  knees: [
    [-0.2, -0.6, -0.5],
    [1, 0.05, -0.3],
  ],
  hands: [[-0.16, 0.035, -0.78], zero],
  onR: ['waist', [0.09, 0.02, -0.16]],
  elbows: [
    [-1, -0.25, 0.2],
    [1, 0.2, 0.3],
  ],
  palms: [down, [-0.4, 0.9, 0.1]],
  points: [
    [0.1, 0, -1],
    [-1, 0, 0.3],
  ],
})
// Back on the feet.
const push = spec(crawl, {
  hips: [-0.02, 0.3, 0.16],
  turn: [-1.12, -0.15, 0],
  waist: [0.05, 0, 0],
  chest: [0.05, 0, 0],
  head: [0.4, 0, 0],
  feet: [
    [-0.14, 0.08, 0.6],
    [0.13, 0.1, 0.52],
  ],
  tip: [-1.2, -1.1],
  free: [0.3, 0.3],
  knees: [
    [0.45, -1, -0.5],
    [0.5, -1, -0.6],
  ],
  hands: [
    [-0.24, 0.035, -0.5],
    [0.22, 0.035, -0.44],
  ],
  elbows: [
    [-1, 0, 0.4],
    [1, 0, 0.4],
  ],
  palms: [down, down],
  points: [
    [0.1, 0, -1],
    [-0.1, 0, -1],
  ],
})
const halfway = spec(kneel, {
  hips: [0, 0.52, 0.08],
  turn: [-0.42, 0, 0],
  waist: [-0.26, 0, 0],
  chest: [-0.12, 0, 0],
  head: [0.3, 0, 0],
  hands: [
    [-0.16, 0.56, -0.3],
    [0.24, 0.42, -0.2],
  ],
  palms: [down, zero],
  points: [[0.4, -0.1, -1], zero],
})
const rising = spec(stand, {
  hips: [0, 0.76, 0.04],
  turn: [-0.3, 0, 0],
  waist: [-0.2, 0, 0],
  chest: [-0.1, 0, 0],
  head: [0.25, 0, 0],
  feet: [
    [-0.13, 0.09, -0.16],
    [0.12, 0.13, 0.16],
  ],
  tip: [0, -0.5],
  hands: [
    [-0.2, 0.68, -0.26],
    [0.28, 0.66, -0.06],
  ],
})
// ---- Dead ---- Rest poses for bodies that have no ragdoll of their own.
const onBack = spec(stand, {
  hips: [0, 0.115, -0.05],
  turn: [1.5, 0.12, 0],
  waist: [0.02, 0.05, 0.05],
  chest: [0.02, 0.04, 0.04],
  head: [0.05, 0.6, 0],
  feet: [
    [-0.2, 0.06, -0.86],
    [0.16, 0.07, -0.72],
  ],
  free: [1, 1],
  knees: [
    [-0.5, 1, 0],
    [0.9, 0.7, 0],
  ],
  hands: [
    [-0.56, 0.05, 0.3],
    [0.4, 0.05, 0.1],
  ],
  elbows: [
    [-0.6, 0.1, -0.5],
    [0.9, 0.1, 0.2],
  ],
  curl: [0.45, 0.5],
  look: 0,
  shut: 1,
})
const onFront = spec(onBack, {
  hips: [0, 0.12, 0.05],
  turn: [-1.52, 0.14, 0],
  waist: [0.03, 0.04, 0.04],
  chest: [0.03, 0.04, 0.05],
  head: [0.1, -0.9, 0],
  feet: [
    [-0.18, 0.07, 0.86],
    [0.2, 0.07, 0.74],
  ],
  knees: [
    [-0.5, -0.8, 0],
    [1, -0.2, 0],
  ],
  hands: [
    [-0.34, 0.05, -0.72],
    [0.42, 0.05, 0.02],
  ],
  elbows: [
    [-1, 0, 0.3],
    [1, 0.2, 0.2],
  ],
})
const onSide = spec(onFront, {
  hips: [0, 0.14, 0.02],
  turn: [-1.5, -1.25, 0],
  waist: [-0.1, 0, 0.02],
  chest: [-0.12, 0, 0.04],
  head: [-0.15, -0.1, 0.25],
  feet: [
    [0.06, 0.065, 0.78],
    [0.34, 0.07, 0.6],
  ],
  knees: [
    [1, 0, -0.1],
    [1, 0.15, -0.3],
  ],
  hands: [
    [0.34, 0.05, -0.42],
    [0.4, 0.07, -0.2],
  ],
  elbows: [
    [0.3, 0, -0.5],
    [0.5, 0.8, 0],
  ],
})
// Back against a wall, arms folded.
const wall = spec(stand, {
  hips: [0, 0.89, 0.1],
  turn: [0.16, 0, 0],
  waist: [-0.04, 0, 0],
  chest: [-0.06, 0, 0],
  head: [-0.04, 0, 0],
  feet: [
    [-0.09, 0.09, -0.16],
    [0.02, 0.1, -0.24],
  ],
  tip: [0, 0.1],
  toe: [0.1, 0.5],
  onL: ['chest', [0.13, -0.05, -0.17]],
  onR: ['chest', [-0.12, -0.02, -0.2]],
  elbows: [
    [-0.8, -0.9, -0.1],
    [0.8, -0.9, -0.1],
  ],
  palms: [
    [0, 0.2, 1],
    [0, 0.1, 1],
  ],
  points: [
    [1, 0.3, 0],
    [-1, 0.35, 0],
  ],
  curl: [0.35, 0.35],
})

export type Clip = { t: number[]; k: Stance[] }
const pose = (s: Spec): Stance => Float32Array.from(flat(s))
const clip = (...keys: [number, Spec][]): Clip => ({
  t: keys.map((o) => o[0]),
  k: keys.map((o) => pose(o[1])),
})
export const clips = {
  bench: clip([0, before], [0.42, dip], [0.95, bench]),
  floor: clip([0, stand], [0.5, squat], [1.15, floor]),
  kneel: clip([0, stand], [0.5, kneel]),
  low: clip([0, stand], [0.3, low]),
  down: clip([0, flinch], [0.3, buckle], [0.58, knees], [0.95, tipping], [1.45, prop]),
  rise: clip([0, prop], [0.42, push], [0.85, halfway], [1.2, rising], [1.55, stand]),
  lean: clip([0, stand], [0.7, wall]),
  back: clip([0, flinch], [0.7, onBack]),
  front: clip([0, flinch], [0.3, buckle], [0.9, onFront]),
  side: clip([0, flinch], [0.3, buckle], [0.9, onSide]),
}
export type ClipName = keyof typeof clips
export const length = (c: Clip) => c.t[c.t.length - 1]
export const poses = {
  bench: [pose(bench), pose(benchLean), pose(benchBack)],
  floor: [pose(floor), pose(floorCross), pose(floorBack)],
  plea: pose(plea),
  crawl: pose(crawl),
}
// Smooth curve through the keys that never overshoots one. Both ends come to rest.
export function read(c: Clip, at: number, out: Stance) {
  const { t, k } = c,
    last = t.length - 1
  if (at <= t[0]) return out.set(k[0])
  if (at >= t[last]) return out.set(k[last])
  let i = 0
  while (t[i + 1] < at) i++
  const h = t[i + 1] - t[i],
    u = (at - t[i]) / h,
    u2 = u * u,
    u3 = u2 * u,
    a = 2 * u3 - 3 * u2 + 1,
    b = (u3 - 2 * u2 + u) * h,
    d = 3 * u2 - 2 * u3,
    e = (u3 - u2) * h,
    k0 = k[i],
    k1 = k[i + 1]
  for (let n = 0; n < size; n++) {
    const s = (k1[n] - k0[n]) / h,
      past = i ? (k0[n] - k[i - 1][n]) / (t[i] - t[i - 1]) : 0,
      next = i + 1 < last ? (k[i + 2][n] - k1[n]) / (t[i + 2] - t[i + 1]) : 0,
      m0 = past * s > 0 ? (2 * past * s) / (past + s) : 0,
      m1 = next * s > 0 ? (2 * next * s) / (next + s) : 0
    out[n] = a * k0[n] + b * m0 + d * k1[n] + e * m1
  }
}
export function mix(out: Stance, to: Stance, w: number) {
  if (w > 0) for (let n = 0; n < size; n++) out[n] += (to[n] - out[n]) * w
}
