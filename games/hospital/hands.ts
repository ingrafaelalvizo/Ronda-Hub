// Gloved first person hands and instruments, in metres.
// Hand space: palm at the origin, fingers along +y, back of the hand toward +z, thumb on -x.
import * as T from 'three'
import { Clay, solid, type V3 } from './clay'
import type { Tool } from './proc'

const glove = 0x7cc9e8,
  shade = 0x64b4d6,
  chrome = { metal: 0.85, rough: 0.24 },
  soft = { rough: 0.42 }
type Grip = 'pinch' | 'flat' | 'fist'
function finger(c: Clay, pts: V3[], r: number) {
  for (let i = 0; i < pts.length - 1; i++)
    c.limb(glove, pts[i], pts[i + 1], r * (1 - i * 0.07), r * (1 - (i + 1) * 0.07), { ...soft, sides: 12 })
  const [x, y, z] = pts[pts.length - 1]
  c.ball(glove, x, y, z, r * 2, r * 2, r * 2, soft)
}
function hand(c: Clay, grip: Grip, sleeve: number) {
  // Palm, wrist, forearm
  c.loft(
    glove,
    [
      { at: [0, -0.078, 0.004], rx: 0.026, rz: 0.021 },
      { at: [0, -0.052, 0.003], rx: 0.03, rz: 0.021, flat: 2.3 },
      { at: [0, -0.02, 0.0], rx: 0.04, rz: 0.021, flat: 2.6 },
      { at: [0, 0.018, 0.0], rx: 0.044, rz: 0.019, flat: 2.9 },
      { at: [0, 0.046, -0.002], rx: 0.043, rz: 0.0155, flat: 2.9 },
      { at: [0, 0.056, -0.004], rx: 0.036, rz: 0.01, flat: 2.6 },
    ],
    { ...soft, seg: 24 },
  )
  c.ball(glove, -0.026, -0.02, -0.012, 0.045, 0.07, 0.036, soft)
  c.loft(
    glove,
    [
      { at: [0, -0.2, 0.018], rx: 0.036, rz: 0.033 },
      { at: [0, -0.14, 0.012], rx: 0.031, rz: 0.028 },
      { at: [0, -0.07, 0.004], rx: 0.0265, rz: 0.0215 },
    ],
    { ...soft, seg: 20 },
  )
  c.ring(shade, 0, -0.2, 0.018, 0.0355, 0.0035, { rot: [Math.PI / 2 - 0.1, 0, 0], ...soft })
  c.loft(
    sleeve,
    [
      { at: [0, -1.97, 0.72], rx: 0.096, rz: 0.09 },
      { at: [0, -0.82, 0.15], rx: 0.077, rz: 0.07 },
      { at: [0, -0.6, 0.075], rx: 0.064, rz: 0.06 },
      { at: [0, -0.35, 0.036], rx: 0.053, rz: 0.049 },
      { at: [0, -0.195, 0.018], rx: 0.043, rz: 0.039 },
    ],
    { rough: 0.9, seg: 20 },
  )
  const x = [-0.03, -0.0095, 0.0115, 0.031]
  if (grip === 'flat') {
    const l = [0.07, 0.079, 0.073, 0.056]
    x.forEach((b, i) =>
      finger(
        c,
        [
          [b, 0.048, -0.004],
          [b * 1.08, 0.048 + l[i] * 0.45, -0.002],
          [b * 1.1, 0.048 + l[i] * 0.8, -0.01],
          [b * 1.1, 0.048 + l[i], -0.02],
        ],
        0.0098 - (i === 3 ? 0.0012 : 0),
      ),
    )
    finger(
      c,
      [
        [-0.036, -0.012, -0.008],
        [-0.058, 0.018, -0.014],
        [-0.068, 0.045, -0.018],
      ],
      0.0112,
    )
  } else if (grip === 'fist') {
    x.forEach((b, i) =>
      finger(
        c,
        [
          [b, 0.048, -0.004],
          [b, 0.07 - i * 0.002, -0.02],
          [b, 0.058, -0.045],
          [b, 0.034, -0.044],
        ],
        0.0104 - (i === 3 ? 0.0012 : 0),
      ),
    )
    finger(
      c,
      [
        [-0.036, -0.01, -0.012],
        [-0.044, 0.022, -0.035],
        [-0.02, 0.044, -0.056],
      ],
      0.0114,
    )
  } else {
    finger(
      c,
      [
        [-0.03, 0.048, -0.004],
        [-0.032, 0.083, -0.012],
        [-0.028, 0.099, -0.036],
        [-0.023, 0.101, -0.058],
      ],
      0.0098,
    )
    finger(
      c,
      [
        [-0.0095, 0.05, -0.004],
        [-0.009, 0.082, -0.018],
        [-0.01, 0.091, -0.045],
        [-0.012, 0.086, -0.066],
      ],
      0.01,
    )
    finger(
      c,
      [
        [0.0115, 0.048, -0.004],
        [0.013, 0.072, -0.022],
        [0.011, 0.066, -0.05],
        [0.006, 0.052, -0.062],
      ],
      0.0096,
    )
    finger(
      c,
      [
        [0.031, 0.043, -0.005],
        [0.034, 0.062, -0.022],
        [0.031, 0.052, -0.046],
        [0.024, 0.038, -0.054],
      ],
      0.0086,
    )
    finger(
      c,
      [
        [-0.034, -0.008, -0.01],
        [-0.05, 0.028, -0.034],
        [-0.036, 0.068, -0.062],
      ],
      0.0112,
    )
  }
}
const grips: Record<Tool, Grip> = {
  none: 'flat',
  swab: 'pinch',
  scalpel: 'pinch',
  clamp: 'pinch',
  tweezers: 'pinch',
  needle: 'pinch',
  syringe: 'pinch',
  glue: 'pinch',
  pad: 'flat',
  bandage: 'fist',
  hand: 'flat',
  paddles: 'fist',
  bag: 'fist',
  bottle: 'fist',
  wrench: 'fist',
  scope: 'flat',
  thermo: 'fist',
  hammer: 'fist',
  light: 'pinch',
}
// Working end of each instrument in hand space.
const pinch = new T.Vector3(-0.026, 0.084, -0.062),
  axis = new T.Vector3(-0.02, 0.62, -0.78).normalize()
const reach: Partial<Record<Tool, number>> = {
  swab: 0.085,
  scalpel: 0.07,
  clamp: 0.09,
  tweezers: 0.075,
  needle: 0.06,
  syringe: 0.1,
  glue: 0.05,
  light: 0.07,
}
export function tipOf(tool: Tool) {
  const far = reach[tool]
  if (far !== undefined) return pinch.clone().addScaledVector(axis, far)
  if (tool === 'thermo') return new T.Vector3(0, 0.17, -0.05)
  if (tool === 'hammer') return new T.Vector3(-0.005, 0.2, -0.05)
  if (tool === 'paddles') return new T.Vector3(0, 0.03, -0.12)
  if (tool === 'wrench') return new T.Vector3(0, 0.17, -0.05)
  if (tool === 'bandage' || tool === 'bag' || tool === 'bottle') return new T.Vector3(0, 0.05, -0.08)
  if (tool === 'scope' || tool === 'pad') return new T.Vector3(-0.002, 0.095, -0.035)
  return new T.Vector3(-0.0105, 0.13, -0.03)
}
function instrument(c: Clay, tool: Tool) {
  // Everything pinched is drawn along +y with the tip at y = reach.
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis),
    e = new T.Euler().setFromQuaternion(q),
    along = (draw: () => void) => c.at(pinch.x, pinch.y, pinch.z, e.x, e.y, e.z, draw)
  const far = reach[tool] ?? 0
  switch (tool) {
    case 'swab':
      along(() => {
        c.limb(0xf2efe6, [0, -0.09, 0], [0, far - 0.02, 0], 0.0022, 0.0022)
        c.ball(0xffffff, 0, far - 0.012, 0, 0.022, 0.034, 0.022, { rough: 1 })
      })
      break
    case 'scalpel':
      along(() => {
        c.box(0xcfd9de, 0, -0.02, 0, 0.0075, 0.13, 0.0035, { ...chrome, bevel: 0.0015 })
        for (let i = 0; i < 4; i++) c.box(0x8b98a0, 0, 0.008 + i * 0.006, 0, 0.0082, 0.002, 0.0042, chrome)
        c.box(0xf2f7fa, -0.0006, far - 0.016, 0, 0.006, 0.032, 0.0012, {
          ...chrome,
          rot: [0, 0, 0.09],
          bevel: 0.0004,
        })
      })
      break
    case 'tweezers':
      along(() => {
        for (const s of [-1, 1]) {
          c.limb(0xdbe5ea, [0, -0.075, 0], [s * 0.0062, 0.005, 0], 0.0024, 0.0022, chrome)
          c.limb(0xdbe5ea, [s * 0.0062, 0.005, 0], [s * 0.0014, far, 0], 0.0022, 0.0011, chrome)
        }
      })
      break
    case 'clamp':
      along(() => {
        for (const s of [-1, 1]) {
          c.limb(0xdbe5ea, [s * 0.017, -0.06, 0], [-s * 0.002, 0.035, 0], 0.0024, 0.0026, chrome)
          c.limb(0xdbe5ea, [-s * 0.002, 0.035, 0], [-s * 0.0006, far, 0], 0.0026, 0.0012, chrome)
          c.ring(0xdbe5ea, s * 0.026, -0.07, 0, 0.0105, 0.0021, chrome)
        }
      })
      break
    case 'needle':
      along(() => {
        for (const s of [-1, 1]) {
          c.limb(0xe4c15a, [s * 0.013, -0.075, 0], [s * 0.001, 0.02, 0], 0.0023, 0.0025, chrome)
          c.limb(0xdbe5ea, [s * 0.001, 0.02, 0], [s * 0.0006, far - 0.012, 0], 0.0026, 0.0015, chrome)
        }
        c.ring(0xf4f8fa, -0.007, far - 0.008, 0, 0.0095, 0.0009, chrome, Math.PI)
      })
      break
    case 'syringe':
      along(() => {
        c.limb(0xf0f6f8, [0, far - 0.034, 0], [0, far, 0], 0.0008, 0.0005, chrome)
        c.tube(0x4aa8d8, 0, far - 0.038, 0, 0.007, 0.01, 0.007, { top: 0.25 })
        c.tube(0xd9f2fa, 0, far - 0.075, 0, 0.0145, 0.064, 0.0145, { rough: 0.05 })
        c.tube(0xffd76a, 0, far - 0.062, 0, 0.0122, 0.036, 0.0122, { rough: 0.1, glow: 0.25 })
        for (let i = 0; i < 5; i++)
          c.box(0x2f5870, 0, far - 0.05 - i * 0.009, 0.0074, 0.006, 0.0009, 0.0004, { bevel: 0 })
        c.tube(0xffffff, 0, far - 0.108, 0, 0.026, 0.003, 0.012)
        c.tube(0xffffff, 0, far - 0.128, 0, 0.006, 0.05, 0.006)
        c.tube(0xffffff, 0, far - 0.153, 0, 0.018, 0.003, 0.018)
      })
      break
    case 'glue':
      along(() => {
        c.tube(0xffb44a, 0, -0.02, 0, 0.024, 0.075, 0.014, { rough: 0.35 })
        c.box(0xffffff, 0, -0.02, 0.0072, 0.018, 0.034, 0.001, { bevel: 0 })
        c.ball(0xe8506a, 0, -0.02, 0.0078, 0.012, 0.012, 0.001)
        c.cone(0xffffff, 0, far - 0.016, 0, 0.012, 0.034, 0.012, { rough: 0.4 })
      })
      break
    case 'light':
      along(() => {
        c.tube(0x2d323d, 0, -0.01, 0, 0.012, 0.12, 0.012, chrome)
        c.tube(0xd9e2e6, 0, far - 0.014, 0, 0.0145, 0.022, 0.0145, chrome)
        c.tube(0xfff4c8, 0, far - 0.002, 0, 0.011, 0.002, 0.011, { glow: 3 })
      })
      break
    case 'scope':
      c.tube(0xd6dfe4, -0.002, 0.095, -0.029, 0.036, 0.012, 0.036, { ...chrome, rot: [Math.PI / 2, 0, 0] })
      c.tube(0x2d323d, -0.002, 0.095, -0.0365, 0.039, 0.003, 0.039, { rot: [Math.PI / 2, 0, 0] })
      c.wire(
        0x2d323d,
        [
          [-0.002, 0.09, -0.02],
          [-0.05, 0.08, 0.015],
          [-0.08, -0.02, 0.05],
          [-0.06, -0.2, 0.09],
          [-0.1, -0.4, 0.14],
        ],
        0.004,
        { rough: 0.4 },
      )
      break
    case 'pad':
      c.box(0xffffff, -0.002, 0.092, -0.034, 0.066, 0.066, 0.009, { rough: 1, bevel: 0.004 })
      break
    case 'thermo':
      c.box(0xf4f7f8, 0, 0.045, -0.032, 0.034, 0.12, 0.034, { rough: 0.35, bevel: 0.01 })
      c.box(0xf4f7f8, 0, 0.12, -0.04, 0.03, 0.06, 0.045, { rough: 0.35, bevel: 0.012 })
      c.box(0x63f0c0, 0, 0.115, -0.0165, 0.021, 0.026, 0.002, { glow: 1, bevel: 0 })
      c.cone(0x4aa8d8, 0, 0.16, -0.05, 0.022, 0.024, 0.022)
      break
    case 'hammer':
      c.limb(0xd9e2e6, [0, -0.03, -0.034], [0, 0.15, -0.034], 0.004, 0.004, chrome)
      c.limb(0x2d323d, [0, -0.05, -0.034], [0, 0.02, -0.034], 0.007, 0.007)
      c.at(0, 0.16, -0.034, 0, 0, 0, () =>
        c.loft(
          0xf0703f,
          [
            { at: [-0.004, 0, 0.028], rx: 0.004, rz: 0.004 },
            { at: [0, 0, 0.01], rx: 0.014, rz: 0.017 },
            { at: [0, 0.0, -0.022], rx: 0.007, rz: 0.012 },
          ],
          { rough: 0.6 },
        ),
      )
      break
    case 'paddles':
      c.box(0xf5c542, 0, 0.03, -0.045, 0.06, 0.05, 0.04, { rough: 0.4, bevel: 0.01 })
      c.box(0x2d323d, 0, 0.03, -0.088, 0.03, 0.03, 0.05)
      c.box(0xe8ecee, 0, 0.03, -0.116, 0.085, 0.07, 0.01, { ...chrome, bevel: 0.004 })
      c.ball(0xff4a3a, -0.02, 0.05, -0.022, 0.014, 0.014, 0.008, { glow: 1.2 })
      break
    case 'bandage':
      c.tube(0xffffff, 0, 0.05, -0.045, 0.05, 0.085, 0.05, { rot: [0, 0, Math.PI / 2], rough: 1 })
      c.tube(0xd8cdb8, 0, 0.05, -0.045, 0.017, 0.088, 0.017, { rot: [0, 0, Math.PI / 2] })
      break
    case 'bag':
      c.at(0, 0.055, -0.055, 0, 0, Math.PI / 2, () =>
        c.loft(
          0x4fb3c8,
          [
            { at: [0, -0.1, 0], rx: 0.015, rz: 0.015 },
            { at: [0, -0.07, 0], rx: 0.04, rz: 0.04 },
            { at: [0, 0, 0], rx: 0.05, rz: 0.05 },
            { at: [0, 0.07, 0], rx: 0.04, rz: 0.04 },
            { at: [0, 0.1, 0], rx: 0.016, rz: 0.016 },
          ],
          { rough: 0.35 },
        ),
      )
      break
    case 'bottle':
      c.tube(0xf28c3a, 0, 0.055, -0.045, 0.05, 0.085, 0.05, { rough: 0.2 })
      c.box(0xffffff, 0, 0.055, -0.0195, 0.04, 0.045, 0.002, { bevel: 0.0005 })
      break
    case 'wrench':
      c.box(0xd9e2e6, 0, 0.05, -0.038, 0.014, 0.17, 0.008, { ...chrome, bevel: 0.003 })
      c.ring(0xd9e2e6, 0, 0.152, -0.038, 0.015, 0.006, chrome, Math.PI * 1.5)
      break
  }
}
export class Hand {
  readonly root = new T.Group()
  private models = new Map<Tool, T.Mesh>()
  private shown?: T.Mesh
  tool: Tool = 'none'
  constructor(
    parent: T.Object3D,
    private material: T.Material,
    private left = false,
  ) {
    parent.add(this.root)
    this.root.visible = false
  }
  private sleeve = 0xffffff
  wear(color: number) {
    if (color === this.sleeve) return
    this.sleeve = color
    for (const m of this.models.values()) {
      m.removeFromParent()
      m.geometry.dispose()
    }
    this.models.clear()
    this.shown = undefined
  }
  hold(tool: Tool) {
    let m = this.models.get(tool)
    if (!m) {
      const c = new Clay()
      const draw = () => {
        hand(c, grips[tool], this.sleeve)
        instrument(c, tool)
      }
      draw()
      m = solid(this.root, c, this.material)
      m.frustumCulled = false
      if (this.left) {
        // A mirrored copy needs its winding turned around.
        const g = m.geometry,
          I = g.index!
        g.scale(-1, 1, 1)
        for (let i = 0; i < I.count; i += 3) {
          const a = I.getX(i)
          I.setX(i, I.getX(i + 1))
          I.setX(i + 1, a)
        }
      }
      this.models.set(tool, m)
    }
    if (this.shown && this.shown !== m) this.shown.visible = false
    m.visible = true
    this.shown = m
    this.tool = tool
  }
  // Put the working end at `at` with the hand turned by `turn`.
  place(at: T.Vector3, turn: T.Quaternion) {
    const tip = tipOf(this.tool)
    if (this.left) tip.x *= -1
    this.root.quaternion.copy(turn)
    this.root.position.copy(at).sub(tip.applyQuaternion(turn))
  }
}
