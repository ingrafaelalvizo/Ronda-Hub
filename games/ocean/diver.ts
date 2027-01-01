import { harpoon } from './vessel'
import type { Pose, Rig } from './rig'
import { Forge, tube } from './forge'

const rubber = 0x152332,
  slate = 0x345065,
  ink = 0x07101d,
  gold = 0xf9a62d,
  steel = 0xcddae0,
  lens = 0x349eb7

// Everything here is in metres relative to the mask. The suit pivots at the
// neck to move from a standing gait to a flutter kick without rotating the eyes.
export function divingSuit(parka = false) {
  const f = new Forge()
  const coat = parka ? 0xdf541e : slate
  f.add('ball', ink, [0, -0.1, 0], [0.23, 0.26, 0.21])
    .add('ball', coat, [0, -0.39, 0], [0.46, 0.63, 0.32])
    .add('pole', coat, [0, -0.56, 0], [0.4, 0.35, 0.28])
    .add('ball', rubber, [0, -0.72, 0], [0.4, 0.32, 0.27])
    .add('pole', ink, [0, -0.64, 0], [0.44, 0.084, 0.32])
    .add('box', steel, [0, -0.64, -0.16], [0.096, 0.056, 0.018])
  for (const i of [-1, 1]) {
    f.add('ball', coat, [i * 0.2, -0.24, 0], [0.18, 0.22, 0.21])
      .add('box', ink, [i * 0.14, -0.4, -0.114], [0.055, 0.48, 0.056], [0, 0, -i * 0.17])
      .add('box', gold, [i * 0.145, -0.36, -0.148], [0.065, 0.08, 0.022])
      .add('box', rubber, [i * 0.184, -0.65, -0.066], [0.1, 0.115, 0.124])
  }
  if (!parka) {
    f.add('pole', gold, [0, -0.35, 0.2], [0.2, 0.53, 0.2])
      .add('ball', gold, [0, -0.09, 0.2], [0.19, 0.15, 0.19])
      .add('pole', steel, [0, -0.01, 0.2], [0.046, 0.09, 0.05])
    for (const y of [-0.61, -0.24]) f.add('pole', ink, [0, y, 0.2], [0.211, 0.06, 0.211])
    f.shape(
      tube(
        [
          [0, 0.015, 0.2],
          [0.2, 0.06, 0.1],
          [0.23, -0.17, -0.14],
          [0, -0.07, -0.18],
        ],
        0.016,
        0.019,
        ink,
      ),
    )
  }
  return f
}

export function maskCamera(parka = false, armed = false) {
  const f = new Forge()
  f.add('ball', parka ? 0xf6a24a : ink, [0, -0.022, 0], [0.26, 0.32, 0.271])
    .add('ball', parka ? 0x9a5c3b : slate, [0, -0.043, -0.072], [0.211, 0.216, 0.155])
    .add('box', rubber, [0, -0.001, -0.131], [0.239, 0.102, 0.08])
    .add('box', gold, [0, 0.044, -0.167], [0.225, 0.013, 0.02])
  for (const i of [-1, 1]) {
    f.add('ball', lens, [i * 0.053, 0, -0.169], [0.104, 0.073, 0.036])
      .add('bead', steel, [i * 0.053 - 0.019, 0.012, -0.185], [0.029, 0.013, 0.005])
      .shape(
        tube(
          [
            [i * 0.21, -0.24, 0],
            [i * 0.285, -0.37, -0.16],
            [i * 0.224, -0.26, -0.32],
            [i * 0.155, -0.11, -0.43],
          ],
          0.084,
          0.055,
          parka ? 0xe66028 : rubber,
        ),
      )
      .add('ball', ink, [i * 0.15, -0.113, -0.424], [0.118, 0.141, 0.121])
    if (!armed)
      f.add('box', gold, [i * 0.132, -0.101, -0.447], [0.053, 0.174, 0.073])
        .add('box', slate, [i * 0.147, 0.004, -0.456], [0.018, 0.13, 0.018])
        .add('box', steel, [i * 0.147, 0.066, -0.456], [0.069, 0.045, 0.065])
  }
  if (!parka) f.add('pole', rubber, [0, -0.078, -0.158], [0.083, 0.062, 0.083], [Math.PI / 2, 0, 0])
  if (armed)
    return f
      .shape(harpoon(false), [0, -0.075, -0.27])
      .add('box', rubber, [0, -0.116, -0.418], [0.297, 0.045, 0.09])
  f.add('box', rubber, [0, -0.105, -0.428], [0.26, 0.15, 0.108])
    .add('pole', slate, [0, -0.098, -0.5], [0.148, 0.071, 0.148], [Math.PI / 2, 0, 0])
    .add('pole', ink, [0, -0.098, -0.55], [0.118, 0.053, 0.118], [Math.PI / 2, 0, 0])
    .add('ball', lens, [0, -0.098, -0.567], [0.095, 0.095, 0.043])
  return f
}

export function leg(flipper: boolean) {
  const f = new Forge()
    .add('ball', rubber, [0, -0.215, 0], [0.185, 0.569, 0.205])
    .add('ball', slate, [0, -0.46, -0.039], [0.135, 0.151, 0.147])
    .add('ball', rubber, [0, -0.636, 0], [0.132, 0.413, 0.16])
    .add('pole', gold, [0, -0.756, 0], [0.12, 0.045, 0.13])
    .add('ball', ink, [0, -0.844, -0.049], [0.142, 0.132, 0.247])
  if (flipper)
    f.add('box', slate, [0, -1.022, -0.08], [0.195, 0.42, 0.045], [0.14, 0, 0]).add(
      'box',
      gold,
      [0, -1.106, -0.077],
      [0.119, 0.212, 0.033],
      [0.14, 0, 0],
    )
  return f
}

export function diver(r: Rig) {
  const pivot = r.joint(r.tilt, [0, 0, 0])
  pivot.scale.setScalar(1 / 1.82)
  const m = r.material(),
    torso = r.joint(pivot, [0, 0, 0])
  r.mesh(torso, divingSuit().build(), m)
  const mask = r.mesh(pivot, maskCamera().build(), m)
  const weapon = r.mesh(pivot, maskCamera(false, true).build(), m)
  const legs = [-1, 1].map((i) => {
    const legRoot = r.joint(torso, [0.102 * i, -0.735, 0])
    r.mesh(legRoot, leg(false).build(), m)
    const blade = r.mesh(
      legRoot,
      new Forge()
        .add('box', slate, [0, -1.023, -0.08], [0.195, 0.42, 0.045], [0.14, 0, 0])
        .add('box', gold, [0, -1.102, -0.11], [0.12, 0.24, 0.03], [0.14, 0, 0])
        .build(),
      m,
    )
    return { legRoot, blade, i }
  })
  let phase = 0
  return (p: Pose) => {
    phase += p.dt * (2.2 + Math.min(1.7, p.speed) * 3.8)
    torso.rotation.x = p.land ? 0 : -1.32
    mask.visible = !p.armed
    weapon.visible = !!p.armed
    weapon.rotation.x = mask.rotation.x = p.land ? 0 : -0.12 + 0.034 * Math.sin(phase * 0.65)
    for (const { legRoot, blade, i } of legs) {
      legRoot.rotation.x = i * Math.sin(phase) * Math.min(0.55, (p.land ? 0 : 0.095) + p.speed * 0.26)
      blade.visible = !p.land
    }
    r.flex.bend.w = p.flash
  }
}
