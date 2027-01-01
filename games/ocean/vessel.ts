import { Forge } from './forge'
import { helm, yacht } from './dive'

const hull = 0x17435c,
  white = 0xe4ebdf,
  orange = 0xf0631f,
  dark = 0x162730,
  rail = 0xacbbc0,
  glass = 0x2b5c67,
  steel = 0xdfe9ec
const across: [number, number, number] = [0, 0, Math.PI / 2],
  along: [number, number, number] = [Math.PI / 2, 0, 0]

// An open foredeck with gaps in the rail for diving. The polar vessel uses
// the same hull at expedition scale but has a bridge, funnel and rescue boat.
const liveries = [hull, 0xb8402f, 0x1f7a70, 0xe0a22c, 0x5a3f7d]
export const wheelAt = { x: helm.x, y: yacht.deck + 1.06, z: helm.z - 0.6 }
export function researchBoat(polar = false, livery = 0) {
  const f = new Forge(),
    paint = polar ? orange : liveries[livery]
  const length = yacht.stern + yacht.bow
  f.add('ball', dark, [0, -0.35, 0.5], [4.46, 2.03, length])
    .add('box', paint, [0, 0.33, 0.5], [4.5, 1.5, length])
    .add('box', white, [0, 0.91, 0.5], [4.54, 0.095, length + 0.02])
    .add('box', 0x816451, [0, 1.03, 0.5], [4.51, 0.16, length + 0.01])
  for (let i = -8; i <= 8; i++)
    f.add('box', i % 3 ? 0xc79866 : 0xba895c, [i * 0.26, 1.11, 0.49], [0.251, 0.02, length - 0.03])
  f.add('box', white, [0, 1.93, 3.72], [3.69, 1.64, 3.8])
    .add('box', glass, [0, 2.84, 3.54], [3.73, 1.02, 3.63], [-0.11, 0, 0])
    .add('box', paint, [0, 3.41, 3.74], [4.13, 0.17, 4.37])
    .add('box', white, [0, 3.52, 3.74], [4.16, 0.1, 4.38])
    .add('box', dark, [0, 2.04, 1.8], [0.88, 1.82, 0.1])
    .add('box', glass, [0, 2.35, 1.73], [0.68, 0.66, 0.08])
    .add('pole', rail, [0, 4.44, 3.5], [0.09, 2.5, 0.09])
    .add('box', white, [0, 5.41, 3.5], [1.42, 0.19, 0.3])
    .add('pole', white, [1, 3.89, 3.55], [0.51, 0.67, 0.51])
    .add('dome', white, [1, 4.21, 3.55], [0.5, 0.5, 0.5])
  for (const i of [-1, 1]) {
    f.add('box', white, [i * 0.95, 2.87, 1.68], [0.075, 0.95, 0.18], [-0.11, 0, 0])
      .add('ring', orange, [i * 1.22, 1.83, 1.77], [0.82, 0.82, 0.82])
      .add('box', i < 0 ? 0xe14d32 : 0x2ee1a7, [i * 2.03, 3.42, 1.77], [0.09, 0.13, 0.27])
    for (const z of [-5.21, -3.75, -2.34, 0.69, 2.35, 4.44, 6.12]) {
      f.add('pole', rail, [i * 2.14, 1.57, z], [0.053, 0.9, 0.053])
        .add('pole', dark, [i * 2.273, 0.58, z], [0.32, 0.05, 0.32], across)
        .add('pole', glass, [i * 2.302, 0.58, z], [0.227, 0.05, 0.227], across)
    }
    for (const y of [1.55, 2.02]) {
      f.add('pole', rail, [i * 2.14, y, -3.78], [0.052, 2.91, 0.052], along).add(
        'pole',
        rail,
        [i * 2.14, y, 3.41],
        [0.052, 5.53, 0.052],
        along,
      )
    }
    f.add('box', white, [i * 1.68, 1.33, -4.59], [0.81, 0.39, 0.92])
      .add('box', hull, [i * 1.68, 1.56, -4.59], [0.81, 0.085, 0.92])
      .add('pole', orange, [i * 0.93, 1.123, -4.54], [0.04, 1.67, 0.035], along)
  }
  for (let i = 0; i < 3; i++)
    for (const side of [-1, 1])
      f.add('box', white, [side * 0.28, 1.126, -3.5 - i * 0.46], [0.67, 0.014, 0.099], [0, -0.52 * side, 0])
  if (!polar) {
    // Steering console on the port side, and two outboard engines.
    const { x, z } = wheelAt
    f.add('box', white, [x, yacht.deck + 0.43, z - 0.24], [0.82, 0.86, 0.36])
      .add('box', dark, [x, yacht.deck + 0.95, z - 0.2], [0.84, 0.07, 0.5], [0.45, 0, 0])
      // An open frame, so the driver sees the water ahead.
      .add('pole', rail, [x - 0.4, yacht.deck + 1.08, z - 0.4], [0.03, 0.26, 0.03])
      .add('pole', rail, [x + 0.4, yacht.deck + 1.08, z - 0.4], [0.03, 0.26, 0.03])
      .add('pole', rail, [x, yacht.deck + 1.21, z - 0.4], [0.03, 0.83, 0.03], [0, 0, Math.PI / 2])
      .add('pole', rail, [x, yacht.deck + 0.95, z - 0.06], [0.06, 0.24, 0.06], [Math.PI / 2 - 0.5, 0, 0])
      .add('pole', rail, [x + 0.33, yacht.deck + 1.06, z - 0.12], [0.035, 0.24, 0.035], [-0.3, 0, 0])
      .add('ball', orange, [x + 0.33, yacht.deck + 1.19, z - 0.16], [0.09, 0.09, 0.09])
    for (let i = 0; i < 3; i++)
      f.add('pole', i === 1 ? orange : steel, [x - 0.22 + i * 0.22, yacht.deck + 1.0, z - 0.19], [0.14, 0.03, 0.14], [0.45, 0, 0])
    for (const i of [-1, 1])
      f.add('box', dark, [i * 0.72, 1.05, yacht.stern + 0.42], [0.55, 0.72, 0.6])
        .add('box', paint, [i * 0.72, 1.42, yacht.stern + 0.42], [0.57, 0.12, 0.62])
        .add('box', rail, [i * 0.72, 0.15, yacht.stern + 0.45], [0.16, 1.5, 0.24])
  }
  if (polar) {
    f.add('box', white, [0, 2.03, -0.2], [3.75, 1.85, 3.76])
      .add('box', glass, [0, 2.36, -0.2], [3.8, 0.47, 3.8])
      .add('pole', orange, [0, 3.75, -0.18], [1.18, 1.69, 1.12])
      .add('pole', dark, [0, 4.52, -0.18], [1.23, 0.29, 1.18])
      .add('ball', orange, [0, 1.82, -3.64], [2.64, 1.17, 1.67])
      .add('box', white, [0, 2.31, -3.64], [1.45, 0.39, 1.14])
  }
  return f.build()
}

export function boatWheel() {
  const f = new Forge().add('ring', dark, [0, 0, 0], [0.52, 0.52, 0.52]).add('ball', orange, [0, 0, 0], [0.1, 0.1, 0.07])
  for (const a of [0, 2.094, 4.189])
    f.add('box', rail, [Math.sin(a) * 0.11, Math.cos(a) * 0.11, 0], [0.03, 0.22, 0.02], [0, 0, -a])
  return f.build()
}

export function harpoon(firstPerson = true) {
  const f = new Forge()
  f.add('pole', dark, [0, 0, -0.5], [0.084, 0.89, 0.084], along)
    .add('box', hull, [0, -0.04, -0.32], [0.099, 0.068, 0.45])
    .add('box', orange, [0, -0.086, -0.18], [0.054, 0.159, 0.072], [-0.29, 0, 0])
    .add('pole', rail, [0, 0.05, -0.64], [0.019, 0.98, 0.019], along)
    .add('cone', white, [0, 0.05, -1.185], [0.04, 0.149, 0.04], [-Math.PI / 2, 0, 0])
    .add('pole', orange, [0, 0, -0.92], [0.139, 0.09, 0.139], along)
    .add('pole', orange, [0, 0, -0.34], [0.105, 0.044, 0.105], along)
  for (const i of [-1, 1]) f.add('pole', 0xb98441, [i * 0.03, 0.026, -0.6], [0.014, 0.63, 0.014], along)
  if (firstPerson)
    f.add('ball', dark, [-0.047, -0.039, -0.51], [0.121, 0.175, 0.143])
      .add('ball', hull, [-0.201, -0.176, -0.41], [0.156, 0.443, 0.165], [-0.58, 0, -0.81])
      .add('pole', orange, [-0.121, -0.118, -0.467], [0.156, 0.037, 0.165], [-0.58, 0, -0.81])
  return f.build()
}
