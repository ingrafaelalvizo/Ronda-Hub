// Little animal caddies. One procedural rig, eight species.
import * as T from 'three'
import { clamp, gap } from '../common/net'
import type { Root, World } from '../common/stage'
import { Clay, discard } from './clay'

const species = [
  { fur: 0x9c6b45, belly: 0xf0d6b0, ears: 'round', snout: 0xf0d6b0 }, // otter
  { fur: 0x2d3444, belly: 0xffffff, ears: 'none', snout: 0xff9a3c }, // puffin
  { fur: 0xf0a04b, belly: 0xfff0d8, ears: 'point', snout: 0xfff0d8 }, // cat
  { fur: 0x68b85a, belly: 0xe6f5b8, ears: 'frog', snout: 0xe6f5b8 }, // frog
  { fur: 0xd9dee8, belly: 0xffffff, ears: 'long', snout: 0xffc3cf }, // bunny
  { fur: 0x7f8aa3, belly: 0xdfe6f0, ears: 'none', snout: 0xdfe6f0 }, // seal
  { fur: 0xe2725b, belly: 0xffe7d2, ears: 'point', snout: 0xffffff }, // fox
  { fur: 0xf4efe6, belly: 0xffffff, ears: 'round', snout: 0xe3d5c4 }, // bear
] as const
export type Mood = 'idle' | 'aim' | 'watch' | 'cheer' | 'sulk' | 'swim' | 'wave'
export function hatMesh(w: World, parent: Root, n: number) {
  const c = new Clay()
  if (n === 1)
    c.ring(0xffffff, 0, 0.02, 0, 0.24, 0.035, [Math.PI / 2]).add(
      new T.CylinderGeometry(0.27, 0.27, 0.025, 20, 1, false, -1.2, 2.4),
      0xff5d6c,
      0,
      0.02,
      0.1,
      [0.12],
    )
  else if (n === 2)
    c.rod(0xffffff, 0, 0.05, 0, 0.21, 0.09)
      .rod(0x2f5fae, 0, 0.01, 0, 0.215, 0.04)
      .orb(0xffffff, 0, 0.1, 0, 0.36, 0.1, 0.36)
  else if (n === 3)
    c.rod(0xffffff, 0, 0.13, 0, 0.21, 0.12, undefined, 0.28)
      .rod(0x1c2540, 0, 0.05, 0, 0.21, 0.07)
      .orb(0xffc94a, 0, 0.12, 0.23, 0.09, 0.09, 0.04)
      .add(new T.CylinderGeometry(0.24, 0.24, 0.02, 16, 1, false, -1, 2), 0x1c2540, 0, 0.02, 0.07, [0.2])
  else if (n === 4)
    c.orb(0xffd257, 0, 0.03, 0, 0.42, 0.3, 0.42)
      .orb(0xe8573f, 0, 0.03, 0, 0.425, 0.28, 0.2)
      .rod(0x44506a, 0, 0.22, 0, 0.015, 0.12)
  else if (n === 5)
    c.rod(0xff7bb0, 0, 0.2, 0, 0.18, 0.46, undefined, 0.01, 18)
      .ring(0xffe16b, 0, 0.12, 0, 0.145, 0.018, [Math.PI / 2])
      .orb(0xffffff, 0, 0.44, 0, 0.11)
  else if (n === 6)
    c.box(0xff7a2e, 0, 0, 0, 0.44, 0.04, 0.44)
      .rod(0xff7a2e, 0, 0.23, 0, 0.17, 0.44, undefined, 0.04, 18)
      .rod(0xffffff, 0, 0.22, 0, 0.127, 0.1, undefined, 0.095, 18)
  else if (n === 7) {
    c.rod(0xffc94a, 0, 0.06, 0, 0.2, 0.1, undefined, 0.21, 20)
    for (let i = 0; i < 6; i++)
      c.add(
        new T.ConeGeometry(0.06, 0.15, 6),
        0xffc94a,
        Math.sin(i * 1.047) * 0.185,
        0.17,
        Math.cos(i * 1.047) * 0.185,
      ).orb([0xff4f6d, 0x4fc3ff][i % 2], Math.sin(i * 1.047) * 0.205, 0.06, Math.cos(i * 1.047) * 0.205, 0.06)
  } else return undefined
  const g = w.group(parent)
  c.mesh(w, g, n === 7 ? { metal: 0.7, rough: 0.25 } : { rough: 0.6 })
  if (n === 4) {
    const p = w.group(g, 0, 0.29, 0)
    p.name = 'propeller'
    new Clay()
      .box(0x4fc3ff, 0.13, 0, 0, 0.26, 0.015, 0.07, [0.3])
      .box(0xff5d6c, -0.13, 0, 0, 0.26, 0.015, 0.07, [-0.3])
      .mesh(w, p)
  }
  return g
}
export class Caddie {
  root: Root
  private body: Root
  private head: Root
  private arms: Root[]
  private feet: Root[]
  private lids: Root
  private hatRoot: Root
  private hat = -1
  private x = 0
  private z = 0
  private y = 0
  private yaw = Math.PI
  private walk = 0
  private swing = 9
  private since = 0
  private last: Mood = 'idle'
  private placed = false
  private nod = 0
  private turn = 0
  constructor(
    readonly w: World,
    n: number,
    tint: number,
  ) {
    const s = species[n % species.length],
      root = (this.root = w.group(w.scene)),
      body = (this.body = w.group(root, 0, 0.34, 0))
    new Clay()
      .orb(s.fur, 0, 0.06, 0, 0.52, 0.62, 0.46)
      .orb(s.belly, 0, 0.03, 0.055, 0.4, 0.5, 0.4)
      .rod(tint, 0, 0.2, 0, 0.215, 0.1, undefined, 0.17, 20)
      .box(tint, 0.07, 0.11, 0.2, 0.09, 0.18, 0.04, [0.2, 0, 0.25])
      .orb(s.fur, 0, -0.1, -0.26, 0.14, 0.12, 0.26, [0.5])
      .mesh(w, body, { rough: 0.85, detail: 0.5 })
    const head = (this.head = w.group(body, 0, 0.42, 0)),
      c = new Clay().orb(s.fur, 0, 0.06, 0, 0.5, 0.44, 0.46)
    if (n % 8 === 1)
      c.orb(0xffffff, 0, 0.05, 0.07, 0.42, 0.34, 0.36).add(
        new T.ConeGeometry(0.09, 0.24, 10),
        s.snout,
        0,
        0.02,
        0.3,
        [Math.PI / 2],
      )
    else c.orb(s.snout, 0, -0.02, 0.18, 0.24, 0.17, 0.16).orb(0x2a2028, 0, 0.035, 0.265, 0.07, 0.05, 0.05)
    if (s.ears === 'round') for (const d of [-1, 1]) c.orb(s.fur, d * 0.2, 0.23, -0.02, 0.15, 0.15, 0.08)
    if (s.ears === 'point')
      for (const d of [-1, 1])
        c.add(new T.ConeGeometry(0.09, 0.2, 8), s.fur, d * 0.16, 0.28, 0, [0, 0, d * -0.25])
    if (s.ears === 'long')
      for (const d of [-1, 1]) c.pill(s.fur, d * 0.1, 0.4, -0.03, 0.05, 0.24, [0, 0, d * -0.2])
    if (s.ears === 'frog') for (const d of [-1, 1]) c.orb(s.fur, d * 0.14, 0.25, 0.04, 0.17)
    const high = s.ears === 'frog' ? 0.27 : 0.1,
      wide = s.ears === 'frog' ? 0.14 : 0.11,
      deep = s.ears === 'frog' ? 0.115 : 0.2
    for (const d of [-1, 1])
      c.orb(0x1b1720, d * wide, high, deep, 0.075, 0.1, 0.05).orb(
        0xffffff,
        d * wide + 0.015,
        high + 0.025,
        deep + 0.024,
        0.026,
      )
    for (const d of [-1, 1]) c.orb(0xff9d9d, d * 0.17, 0, 0.17, 0.08, 0.05, 0.04)
    c.mesh(w, head, { rough: 0.8, detail: 0.4 })
    this.lids = w.group(head, 0, high, deep)
    const lid = new Clay()
    for (const d of [-1, 1])
      lid.orb(s.ears === 'none' && n % 8 === 1 ? 0xffffff : s.fur, d * wide, 0, 0.008, 0.1, 0.12, 0.06)
    lid.mesh(w, this.lids)
    this.hatRoot = w.group(head, 0, s.ears === 'frog' ? 0.3 : 0.25, -0.02)
    this.arms = [-1, 1].map((d) => {
      const a = w.group(body, d * 0.22, 0.2, 0.04),
        q = new Clay().pill(s.fur, 0, -0.12, 0, 0.055, 0.17).orb(s.belly, 0, -0.24, 0, 0.12)
      if (d === 1)
        q.rod(0xd9dfe8, 0, -0.46, 0.02, 0.014, 0.62)
          .box(0x8892a8, 0, -0.76, 0.06, 0.06, 0.07, 0.19)
          .rod(tint, 0, -0.2, 0.02, 0.022, 0.18)
      q.mesh(w, a, { rough: 0.7 })
      return a
    })
    this.feet = [-1, 1].map((d) => {
      const f = w.group(root, d * 0.12, 0.05, 0.03)
      new Clay().orb(n % 8 === 1 ? 0xff9a3c : s.fur, 0, 0, 0.04, 0.17, 0.1, 0.26).mesh(w, f)
      return f
    })
  }
  wear(n: number) {
    if (n === this.hat) return
    this.hat = n
    for (const c of [...this.hatRoot.children]) discard(this.w, c)
    hatMesh(this.w, this.hatRoot, n)
  }
  putt() {
    this.swing = 0
  }
  // Move toward a spot, face `look`, and act out a mood. `under` returns ground height or undefined over water.
  update(
    dt: number,
    t: number,
    to: { x: number; z: number },
    look: { x: number; z: number },
    mood: Mood,
    under: (x: number, z: number) => number | undefined,
    seed: number,
  ) {
    if (mood !== this.last) {
      this.last = mood
      this.since = 0
    }
    this.since += dt
    this.swing += dt
    const dx = to.x - this.x,
      dz = to.z - this.z,
      d = Math.hypot(dx, dz)
    if (!this.placed || d > 16) {
      this.x = to.x
      this.z = to.z
      this.placed = true
    } else if (d > 0.04 && this.swing > 0.45) {
      const step = Math.min(d, dt * Math.min(9, 1.6 + d * 2.4))
      this.x += (dx / d) * step
      this.z += (dz / d) * step
    }
    const going = clamp((d - 0.1) * 2.5, 0, 1)
    this.walk += dt * (6 + Math.min(d, 4) * 2.6) * going
    const ground = under(this.x, this.z),
      float = ground === undefined
    this.y += ((float ? -0.72 : ground) - this.y) * (1 - Math.exp(-dt * 14))
    const face =
      going > 0.4
        ? Math.atan2(dx, dz)
        : mood === 'aim'
          ? Math.atan2(look.x - this.x, look.z - this.z) - 0.9
          : Math.atan2(look.x - this.x, look.z - this.z)
    this.yaw += gap(face, this.yaw) * (1 - Math.exp(-dt * 9))
    const hop = Math.abs(Math.sin(this.walk)) * 0.13 * going,
      cheer = mood === 'cheer' ? 1 : 0,
      sulk = mood === 'sulk' ? clamp(this.since * 3, 0, 1) : 0,
      beat = this.since * 7 + seed,
      jump = cheer * Math.abs(Math.sin(beat)) * 0.42
    this.root.position.set(this.x, this.y + jump, this.z)
    this.root.rotation.y =
      this.yaw + (cheer && Math.floor(beat / Math.PI) % 4 === 3 ? ((beat / Math.PI) % 1) * Math.PI * 2 : 0)
    const breath = Math.sin(t * 2.4 + seed) * 0.018,
      land = cheer * Math.max(0, 0.5 - Math.abs(Math.sin(beat)) * 2) * 0.24
    this.body.position.y = 0.34 + hop - sulk * 0.07
    this.body.scale.set(1 - breath + land * 0.5, 1 + breath - land, 1 - breath + land * 0.5)
    this.body.rotation.z = Math.sin(this.walk) * 0.13 * going
    this.body.rotation.x = going * 0.16 + sulk * 0.24 + (mood === 'aim' ? 0.16 : 0)
    // Head keeps its eyes on the ball
    const want = clamp(gap(Math.atan2(look.x - this.x, look.z - this.z), this.yaw), -1.1, 1.1) * (1 - sulk)
    this.turn += (want - this.turn) * (1 - Math.exp(-dt * 10))
    this.nod +=
      ((sulk ? 0.6 : mood === 'aim' ? 0.34 : cheer ? -0.3 : 0.06) - this.nod) * (1 - Math.exp(-dt * 8))
    this.head.rotation.set(
      this.nod,
      this.turn + sulk * Math.sin(t * 2.6) * 0.3,
      Math.sin(t * 1.1 + seed * 2) * 0.05,
    )
    const blink = (t + seed * 1.7) % 3.4 < 0.12 || sulk > 0.8
    this.lids.visible = blink
    // Putt: draw back, strike, follow through
    const s = this.swing,
      stroke =
        s < 0.12 ? -s * 5 : s < 0.24 ? -0.6 + (s - 0.12) * 14 : s < 0.75 ? 1.08 * (1 - (s - 0.24) / 0.51) : 0
    const wave = mood === 'wave' ? 1 : 0
    this.arms.forEach((a, i) => {
      const side = i ? 1 : -1,
        step = Math.sin(this.walk + (i ? 0 : Math.PI)) * 0.6 * going
      const grip = mood === 'aim' || s < 0.75 ? 1 : 0
      a.rotation.x +=
        ((grip ? -0.75 : -0.12 - step) - cheer * 2.7 - (wave && !i ? 2.7 : 0) - a.rotation.x) *
        (1 - Math.exp(-dt * 16))
      a.rotation.z =
        side * (grip ? -0.5 : 0.22 + cheer * 0.3) + stroke * 0.9 + (wave && !i ? Math.sin(t * 11) * 0.4 : 0)
    })
    this.feet.forEach((f, i) => {
      const k = this.walk + (i ? 0 : Math.PI)
      f.position.y = 0.05 + Math.max(0, Math.sin(k)) * 0.16 * going
      f.position.z = 0.03 + Math.cos(k) * 0.15 * going
      f.visible = !float
    })
    const p = this.hatRoot.getObjectByName('propeller')
    if (p) p.rotation.y += dt * (4 + going * 22 + cheer * 30)
    return { x: this.x, y: this.y, z: this.z, float, going }
  }
  dispose() {
    discard(this.w, this.root)
  }
}
