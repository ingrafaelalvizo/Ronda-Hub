import type { Clay } from './clay'
import { swatches } from './data'

const trim = { metal: 0.84, rough: 0.29 }
const rubber = 0x222933

// Local origins sit in the palm. The brush tip, lamp beam and duster nozzle point along local -Z.
export const props = {
  brush(c: Clay) {
    c.barZ(0xd59555, 0, 0, 0.03, 0.034, 0.21)
    c.barZ(0xe13f30, 0, 0, 0.09, 0.037, 0.096)
    c.box(0xe7af70, 0, 0, -0.07, 0.081, 0.028, 0.07, { bevel: 0.01 })
    c.box(0xc2c6cd, 0, 0, -0.112, 0.089, 0.034, 0.05, trim)
    for (const z of [-0.096, -0.125]) c.box(0x818b92, 0, 0, z, 0.091, 0.037, 0.005, trim)
    for (let i = -5; i <= 5; i++) {
      c.box(i % 3 ? 0xe3bf80 : 0xc89863, i * 0.0077, 0, -0.154, 0.008, 0.024, 0.041)
    }
  },
  lamp(c: Clay) {
    c.barZ(rubber, 0, 0, 0, 0.052, 0.2)
    for (let i = 0; i < 5; i++) c.barZ(0x535964, 0, 0, i * 0.022 - 0.023, 0.058, 0.011)
    c.barZ(0xeab429, 0, 0, -0.091, 0.082, 0.065)
    c.barZ(0xfff7cd, 0, 0, -0.121, 0.074, 0.012, { glow: 1.1 })
    c.barZ(0xeab429, 0, 0, 0.094, 0.059, 0.02)
    c.tube(0xe25734, 0, 0.028, -0.04, 0.024, 0.015)
  },
  blower(c: Clay) {
    c.box(0x3d9dba, 0, 0, 0, 0.043, 0.151, 0.054, { bevel: 0.012, rot: [0.2, 0, 0] })
    c.barZ(0x42a9c8, 0, 0.058, -0.018, 0.055, 0.133)
    c.barZ(0xdfe5e9, 0, 0.058, -0.15, 0.013, 0.17, trim)
    c.barZ(0xffaf35, 0, 0.058, -0.23, 0.022, 0.031)
    c.box(rubber, 0, 0.02, -0.053, 0.016, 0.056, 0.014, { rot: [-0.2, 0, 0] })
    c.tube(0xdfe5e9, 0, -0.081, -0.014, 0.025, 0.036, trim)
  },
  mug(c: Clay) {
    c.lathe(
      0xfdf5e2,
      0,
      0,
      0,
      [
        [0, -0.066],
        [0.044, -0.066],
        [0.056, -0.056],
        [0.058, 0.061],
        [0.055, 0.065],
        [0.05, 0.062],
        [0.049, -0.051],
        [0, -0.051],
      ],
      { rough: 0.22 },
    )
    c.ring(0xfffaf1, 0.063, 0.002, 0, 0.038, 0.009)
    c.tube(0x552813, 0, 0.05, 0, 0.102, 0.006, { rough: 0.12 })
    c.ring(0xd14427, 0, 0.036, 0, 0.057, 0.003, { rot: [Math.PI / 2, 0, 0] })
    for (const x of [-0.01, 0.01])
      c.box(0xd14427, x, -0.003, 0.057, 0.024, 0.038, 0.004, { rot: [0, 0, x * -65] })
  },
  cat(c: Clay) {
    const fur = { rough: 1 },
      ginger = 0xe99342,
      cream = 0xffe3ba
    c.ball(ginger, -0.026, 0, 0, 0.37, 0.19, 0.232, fur)
    c.ball(cream, 0.013, -0.026, 0.073, 0.24, 0.12, 0.12, fur)
    for (const x of [-0.124, -0.059, 0.005]) {
      c.ring(0xb85926, x, 0.006, 0, 0.089, 0.012, { ...fur, rot: [0, Math.PI / 2, 0] })
      c.ball(cream, x + 0.031, -0.065, 0.098, 0.068, 0.058, 0.096, fur)
    }
    c.ball(ginger, 0.138, 0.045, 0.047, 0.183, 0.155, 0.156, fur)
    for (const side of [-1, 1]) {
      const x = 0.138 + side * 0.05
      c.tube(ginger, x, 0.123, 0.046, 0.077, 0.086, { ...fur, top: 0.04, sides: 5 })
      c.tube(0xffae9e, x, 0.125, 0.061, 0.051, 0.062, { ...fur, top: 0.04, sides: 5 })
      c.ball(0x332329, 0.138 + side * 0.034, 0.058, 0.118, 0.017, 0.023, 0.013)
      c.ball(0xffffff, 0.136 + side * 0.034, 0.064, 0.124, 0.006)
      c.ball(cream, 0.138 + side * 0.015, 0.03, 0.119, 0.041, 0.034, 0.035, fur)
      for (const y of [0.018, 0.029])
        c.limb(cream, [0.138 + side * 0.022, y + 0.001, 0.131], [0.138 + side * 0.095, y, 0.136], 0.0014)
    }
    c.ball(0xae5d56, 0.138, 0.041, 0.136, 0.016, 0.012, 0.012)
  },
  ball(c: Clay) {
    c.ball(0xff5341, 0, 0, 0, 0.202)
    for (const a of [0, Math.PI / 2]) c.ring(0xffffcd, 0, 0, 0, 0.098, 0.005, { rot: [0, a, 0] })
    c.ring(0x51c6bc, 0, 0, 0, 0.093, 0.009, { rot: [Math.PI / 2, 0, 0] })
  },
  cone(c: Clay) {
    c.box(0xf06a22, 0, -0.245, 0, 0.32, 0.04, 0.32)
    c.tube(0xf06a22, 0, 0.005, 0, 0.22, 0.48, { top: 0.1 })
    c.tube(0xf4f1e8, 0, 0.035, 0, 0.157, 0.09, { top: 0.4 })
  },
}

export function computer(c: Clay) {
  c.at([-2.15, 0.885, 3.19], [0, 0.54, 0], () => {
    c.box(rubber, 0, 0.02, 0.18, 0.65, 0.038, 0.38)
    c.box(0x314857, 0, 0.2, 0, 0.659, 0.392, 0.041, { bevel: 0.018 })
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 12; i++)
        c.box(0x62717e, (i - 5.5) * 0.048, 0.045, 0.085 + row * 0.045, 0.042, 0.015, 0.035)
    c.box(0x62717e, 0, 0.042, 0.307, 0.18, 0.008, 0.089)
    c.barZ(0x20edde, 0.292, 0.384, 0.02, 0.013, 0.01, { glow: 2 })
  })
  // A dry palette makes the brush easy to pick out next to the scanner.
  for (const [i, color] of swatches.entries()) c.tube(color, -1.866 + i * 0.047, 0.892, 3.65, 0.043, 0.012)
}
