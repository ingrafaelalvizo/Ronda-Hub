// Handling numbers and body proportions of every car. Lengths in metres, z runs from nose (-) to tail (+).
export type Tune = {
  top: number // m/s without nitro
  push: number
  grip: number
  slide: number // how willingly it holds a drift
  mass: number
  nitro: number
  rough: number // grip kept on gravel, puddles and grass
}
type Key = [z: number, value: number]
export type Shape = {
  length: number
  half: Key[] // half width along the body
  top: Key[] // hood, deck and shoulder line at the centre
  belt: Key[] // shoulder height at the side
  floor: number
  axles: [number, number]
  wheel: number
  cabin: [base: number, screen: number, roof: number, tail: number] // z of screen base, roof front, roof rear, tail end
  roof: number
  roofHalf: number
  spokes: number
  rim: number
  wing: 'none' | 'lip' | 'high' | 'duck' | 'blade'
  lamps: 'round' | 'slit' | 'block' | 'quad'
  tail: 'bar' | 'round' | 'block' | 'slit'
  stripe?: 'twin' | 'side' | 'none'
  vents?: boolean
  scoop?: boolean
  lightbar?: boolean
}
export type Car = { name: string; note: string; paint: number; trim: number; tune: Tune; shape: Shape }
const tune = (o: Partial<Tune>): Tune => ({
  top: 57,
  push: 1,
  grip: 1,
  slide: 1,
  mass: 1,
  nitro: 1,
  rough: 0.72,
  ...o,
})
export const garage: Car[] = [
  {
    name: 'Volt RS',
    note: 'Balanced and easy to place',
    paint: 0xf0402c,
    trim: 0xfff4e2,
    tune: tune({ grip: 1.03 }),
    shape: {
      length: 4.4,
      half: [
        [-2.2, 0.72],
        [-1.9, 0.94],
        [-1.3, 1.03],
        [0, 0.98],
        [1.3, 1.07],
        [1.9, 1],
        [2.2, 0.86],
      ],
      top: [
        [-2.2, 0.6],
        [-1.9, 0.76],
        [-0.9, 0.93],
        [1.6, 0.99],
        [2.05, 0.95],
        [2.2, 0.72],
      ],
      belt: [
        [-2.2, 0.55],
        [-1.6, 0.74],
        [0, 0.82],
        [1.5, 0.92],
        [2.2, 0.72],
      ],
      floor: 0.2,
      axles: [-1.36, 1.34],
      wheel: 0.36,
      cabin: [-0.98, -0.12, 0.85, 1.82],
      roof: 1.33,
      roofHalf: 0.6,
      spokes: 5,
      rim: 0xc9d0d8,
      wing: 'lip',
      lamps: 'slit',
      tail: 'bar',
      stripe: 'twin',
    },
  },
  {
    name: 'Dune 88',
    note: 'Rally car. Loves gravel and long slides',
    paint: 0xf2a81d,
    trim: 0x1b2740,
    tune: tune({ top: 55.5, push: 1.05, grip: 0.98, slide: 1.12, rough: 0.96 }),
    shape: {
      length: 4.15,
      half: [
        [-2.08, 0.84],
        [-1.8, 0.93],
        [-1.3, 1.05],
        [-0.4, 0.95],
        [0.5, 0.95],
        [1.3, 1.06],
        [2.08, 0.92],
      ],
      top: [
        [-2.08, 0.72],
        [-1.95, 0.86],
        [-0.9, 0.98],
        [1.7, 1.02],
        [2.08, 0.95],
      ],
      belt: [
        [-2.08, 0.68],
        [-1.5, 0.86],
        [0, 0.93],
        [1.6, 0.97],
        [2.08, 0.9],
      ],
      floor: 0.3,
      axles: [-1.28, 1.26],
      wheel: 0.39,
      cabin: [-0.92, -0.35, 1.25, 1.96],
      roof: 1.5,
      roofHalf: 0.66,
      spokes: 8,
      rim: 0xf6f1e4,
      wing: 'high',
      lamps: 'quad',
      tail: 'block',
      stripe: 'side',
      scoop: true,
    },
  },
  {
    name: 'Strata GT',
    note: 'Long legs. Best on wide streets',
    paint: 0x2460e6,
    trim: 0xdfe8f5,
    tune: tune({ top: 59.5, push: 0.97 }),
    shape: {
      length: 4.72,
      half: [
        [-2.36, 0.62],
        [-2.05, 0.9],
        [-1.45, 1.03],
        [-0.2, 0.95],
        [1.3, 1.08],
        [2, 0.99],
        [2.36, 0.78],
      ],
      top: [
        [-2.36, 0.52],
        [-2, 0.7],
        [-1.2, 0.87],
        [-0.3, 0.92],
        [1.5, 0.97],
        [2.2, 0.93],
        [2.36, 0.74],
      ],
      belt: [
        [-2.36, 0.5],
        [-1.5, 0.75],
        [0, 0.78],
        [1.4, 0.92],
        [2.36, 0.72],
      ],
      floor: 0.18,
      axles: [-1.48, 1.4],
      wheel: 0.37,
      cabin: [-0.52, 0.3, 0.92, 2.12],
      roof: 1.26,
      roofHalf: 0.57,
      spokes: 10,
      rim: 0x9ba6b5,
      wing: 'duck',
      lamps: 'slit',
      tail: 'round',
      vents: true,
    },
  },
  {
    name: 'My workshop build',
    note: 'Your own design from Pista',
    paint: 0x24c98b,
    trim: 0x10242c,
    tune: tune({}),
    shape: {
      length: 4.3,
      half: [
        [-2.15, 0.7],
        [-1.8, 0.95],
        [-1.3, 1.02],
        [0, 0.94],
        [1.3, 1.06],
        [2.15, 0.88],
      ],
      top: [
        [-2.15, 0.56],
        [-1.8, 0.75],
        [-0.6, 0.92],
        [1.5, 1],
        [2.15, 0.88],
      ],
      belt: [
        [-2.15, 0.52],
        [-1.4, 0.78],
        [0, 0.82],
        [1.4, 0.95],
        [2.15, 0.82],
      ],
      floor: 0.2,
      axles: [-1.34, 1.3],
      wheel: 0.37,
      cabin: [-0.85, -0.05, 0.75, 1.7],
      roof: 1.33,
      roofHalf: 0.58,
      spokes: 6,
      rim: 0xffcf4a,
      wing: 'blade',
      lamps: 'block',
      tail: 'slit',
      stripe: 'twin',
    },
  },
  {
    name: 'Kite 9',
    note: 'Tiny roadster. Quick to turn, easy to push',
    paint: 0xf7f1e4,
    trim: 0xd8322f,
    tune: tune({ top: 55, push: 1.07, grip: 1.08, slide: 0.96, mass: 0.78 }),
    shape: {
      length: 3.8,
      half: [
        [-1.9, 0.6],
        [-1.6, 0.86],
        [-1.15, 0.97],
        [0, 0.86],
        [1.1, 0.99],
        [1.6, 0.9],
        [1.9, 0.68],
      ],
      top: [
        [-1.9, 0.52],
        [-1.55, 0.72],
        [-0.8, 0.84],
        [0.9, 0.88],
        [1.6, 0.82],
        [1.9, 0.6],
      ],
      belt: [
        [-1.9, 0.5],
        [-1.1, 0.76],
        [0, 0.7],
        [1.1, 0.84],
        [1.9, 0.6],
      ],
      floor: 0.19,
      axles: [-1.15, 1.12],
      wheel: 0.34,
      cabin: [-0.6, -0.12, 0.42, 1.25],
      roof: 1.17,
      roofHalf: 0.52,
      spokes: 4,
      rim: 0xe8dcc0,
      wing: 'none',
      lamps: 'round',
      tail: 'round',
      stripe: 'twin',
    },
  },
  {
    name: 'Baron V8',
    note: 'Heavy muscle. Wins every shove',
    paint: 0x18191f,
    trim: 0xffb01f,
    tune: tune({ top: 58, push: 1.05, grip: 0.95, slide: 1.18, mass: 1.35 }),
    shape: {
      length: 4.85,
      half: [
        [-2.42, 0.94],
        [-2.1, 1],
        [-1.4, 1.04],
        [0, 1],
        [1.4, 1.1],
        [2.42, 0.96],
      ],
      top: [
        [-2.42, 0.82],
        [-2.25, 0.92],
        [-0.7, 1],
        [1.7, 1.04],
        [2.3, 1],
        [2.42, 0.9],
      ],
      belt: [
        [-2.42, 0.78],
        [-1.6, 0.9],
        [0, 0.92],
        [1.2, 1],
        [2.42, 0.9],
      ],
      floor: 0.24,
      axles: [-1.5, 1.42],
      wheel: 0.39,
      cabin: [-0.45, 0.22, 1.02, 1.98],
      roof: 1.38,
      roofHalf: 0.62,
      spokes: 5,
      rim: 0xd7dce2,
      wing: 'duck',
      lamps: 'round',
      tail: 'bar',
      stripe: 'twin',
      scoop: true,
    },
  },
  {
    name: 'Lumen X',
    note: 'Fastest in a straight line. Nervous on gravel',
    paint: 0x8a3cf0,
    trim: 0x2ff0e2,
    tune: tune({ top: 61, push: 0.95, grip: 0.99, nitro: 1.08, rough: 0.6 }),
    shape: {
      length: 4.6,
      half: [
        [-2.3, 0.55],
        [-2, 0.9],
        [-1.4, 1.04],
        [-0.1, 0.92],
        [0.7, 1],
        [1.4, 1.1],
        [2.3, 0.96],
      ],
      top: [
        [-2.3, 0.4],
        [-1.9, 0.56],
        [-1.3, 0.8],
        [-0.7, 0.84],
        [0.9, 0.98],
        [1.9, 0.94],
        [2.3, 0.82],
      ],
      belt: [
        [-2.3, 0.38],
        [-1.4, 0.76],
        [-0.5, 0.7],
        [0.8, 0.86],
        [1.5, 0.92],
        [2.3, 0.78],
      ],
      floor: 0.15,
      axles: [-1.42, 1.36],
      wheel: 0.37,
      cabin: [-1.28, -0.3, 0.35, 1.75],
      roof: 1.14,
      roofHalf: 0.5,
      spokes: 7,
      rim: 0x2a2f3a,
      wing: 'blade',
      lamps: 'slit',
      tail: 'slit',
      vents: true,
      lightbar: true,
    },
  },
]
export const tuneOf = (j: { car: number; build: number[] }) =>
  j.car === 3 && j.build.length ? workshop(j.build) : garage[j.car].tune
// Every workshop design shares one budget. More power trades away turn-in.
function workshop(parts: number[]): Tune {
  const v = Math.min(
    2,
    Math.max(0, 1 + (parts[1] + parts[4] + parts[5] - parts[2] - parts[0] - parts[3]) / 4),
  )
  return tune({ push: 0.94 + v * 0.06, top: 56 + v * 1.5, grip: 1.06 - v * 0.05 })
}
