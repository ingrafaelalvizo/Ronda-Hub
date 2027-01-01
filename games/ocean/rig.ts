// What every animal model shares: its pose, its joints and the swimming stroke.
import * as T from 'three'
import { clamp } from '../common/net'
import type { Root, World } from '../common/stage'
import type { Coat, Form, Mouth } from './anatomy'
import { blend, flex, Forge, type Flex, type Look, type Vec, type Wave } from './forge'

export type Pose = {
  t: number
  dt: number
  speed: number // body lengths per second
  run: boolean
  turn: number // steering, -1 to 1
  land: boolean
  air: boolean
  rest: boolean
  tuck: boolean
  bite: number // 0 to 1, opens the mouth
  dash: boolean
  armed?: boolean
  flash: number
  ghost: number
  climb: number // vertical share of the motion
}
export type Rig = {
  w: World
  tilt: Root
  flex: Flex
  ghost: { value: number }
  material: (o?: Look) => T.MeshStandardMaterial
  mesh: (parent: Root, g: T.BufferGeometry, m: T.Material) => T.Mesh
  joint: (parent: Root, p: Vec) => Root
  // A joint that rides on the bending body, so jaws and fins stay attached while it swims.
  hold: (p: Vec) => Root
  wave?: Wave
  // Bones for one seamless body. `rest` is the place of the joint in the modelled pose.
  bone: (parent: Root, rest: Vec) => T.Bone
  skinned: (g: T.BufferGeometry, m: T.Material) => T.SkinnedMesh
}
export type Maker = (r: Rig) => (p: Pose) => void

// Paint helper: back, side and belly tones with a soft edge.
export const shade =
  (back: number, side: number, belly: number, line = -0.1, soft = 0.28) =>
  (s: number) =>
    s > 0.35 ? blend(side, back, (s - 0.35) / 0.4) : blend(belly, side, (s - line + soft) / (soft * 2))
export const speck = (u: number, a: number, n = 1) =>
  Math.sin(u * 91.7 * n + Math.sin(a * 5) * 3.1) * Math.sin(a * Math.round(11 * n) + u * 57)

// Advances the stroke. One clock per body, so a change of speed never makes the tail jump.
// Slow swimmers beat a few times and glide. Fast ones beat all the time, wider and quicker.
export function swim(r: Rig, p: Pose, rate: number, idle = 0.3, glide = 0.45) {
  const { bend } = r.flex,
    effort = p.land || p.rest ? 0.12 : clamp(p.speed, 0, 5),
    push = p.dash ? 1.35 : p.run ? 1.15 : clamp(idle + effort * 0.42, idle, 1),
    coast = p.run || p.dash ? 1 : 1 - glide * (0.5 + 0.5 * Math.sin(bend.x * 0.19)) ** 2
  bend.x +=
    p.dt *
    (rate * (0.3 + effort * 0.5) * (0.6 + 0.4 * coast) + (p.dash ? rate * 1.1 : p.run ? rate * 0.5 : 0))
  bend.y += ((p.rest ? idle * 0.35 : push * coast) - bend.y) * Math.min(1, p.dt * 5)
  bend.z += (-p.turn * (p.land ? 0.12 : 0.34) - bend.z) * Math.min(1, p.dt * 5)
  bend.w = p.flash
  // The head rises as the jaw drops and noses into a climb or dive.
  r.flex.head.x += (p.bite * 0.3 + p.climb * 0.12 - r.flex.head.x) * Math.min(1, p.dt * 16)
  return bend.x
}
// Upper body and hinged lower jaw from one profile.
export function mouthed(
  r: Rig,
  form: Form,
  coat: Coat,
  m: Mouth,
  look: Look,
  o: {
    on?: Root
    rows?: number
    sides?: number
    extra?: (f: Forge) => void
    chin?: (f: Forge) => void
    open: number
    rest?: number
  },
) {
  const f = new Forge().shape(form.build(coat, o.rows, o.sides, m))
  o.extra?.(f)
  // Heads on a neck of their own turn with that joint instead of the swimming wave.
  r.mesh(o.on ?? r.tilt, f.build(), r.material(o.on ? look : { ...look, wave: r.wave }))
  const jaw = o.on ? r.joint(o.on, form.hinge(m)) : r.joint(r.hold(form.hinge(m)), [0, 0, 0]),
    g = new Forge().shape(form.jaw(coat, m, Math.round((o.sides ?? 28) * 0.7)))
  o.chin?.(g)
  r.mesh(jaw, g.build(), r.material(look))
  // Positive pitch lifts the chin, so an open mouth is a negative one.
  return (p: Pose) => {
    const breathe = o.rest ? o.rest * (0.5 + 0.5 * Math.sin(p.t * 2.1)) : 0
    jaw.rotation.x = -(breathe + p.bite * o.open)
  }
}
export function flippers(r: Rig, at: Vec, g: T.BufferGeometry, droop = 0.4, scull = 0.06) {
  const list = [1, -1].map((s) => {
    const j = r.joint(r.hold([at[0] * s, at[1], at[2]]), [0, 0, 0])
    r.mesh(
      j,
      new Forge().shape(g.clone(), [0, 0, 0], [1, 1, 1], [0, 0, (-s * Math.PI) / 2]).build(),
      r.material({ side: T.DoubleSide, rough: 0.4 }),
    )
    return { j, s }
  })
  g.dispose()
  let lean = 0,
    sweep = 0
  return (p: Pose) => {
    // Fins bank into a turn, brake when slow and fold back for a sprint.
    lean += (p.turn - lean) * Math.min(1, p.dt * 7)
    sweep += ((p.dash ? 0.75 : p.run ? 0.38 : 0.06) - sweep) * Math.min(1, p.dt * 6)
    const slow = 1 - Math.min(1, p.speed * 0.7)
    for (const { j, s } of list) {
      j.rotation.z =
        -s * droop - lean * 0.38 + s * Math.sin(p.t * (1.4 + slow * 1.5)) * scull * (1 + slow * 2)
      j.rotation.y = -s * (sweep + Math.sin(p.t * 1.9 + s) * 0.05 * slow)
      j.rotation.x = -p.climb * 0.45 + s * lean * 0.2
    }
  }
}
export { flex }
