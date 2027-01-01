// Limp bodies. Eleven rigid bones on a Rig, solved with position-based dynamics in small substeps:
// ball and hinge joints with limits, real contact points taken from the costume meshes, friction and sleep.
import * as T from 'three'
import type { Rig } from './heroes'

export type Spot = { x: number; y: number; z: number }
export type Terrain = {
  floor: (x: number, y: number, z: number) => number // highest surface at or below y
  hit?: (x: number, y: number, z: number, r: number) => boolean // true when a ball touches a wall
}
type Cone = { x: [number, number]; z: [number, number]; twist: number } // swing around x and z, turn around the bone
type Limit = { hinge: [number, number]; loose: number } | Cone
type Bone = {
  group: T.Object3D
  parent?: Bone
  p: T.Vector3 // centre of mass
  q: T.Quaternion
  op: T.Vector3
  oq: T.Quaternion
  v: T.Vector3
  w: T.Vector3
  im: number
  ii: T.Vector3 // inverse inertia around the own axes
  si: number
  com: T.Vector3 // centre of mass, from the joint
  socket: T.Vector3 // joint, from the centre of mass of the parent
  limit?: Limit
  damp: number
  points: number[] // outermost spots of the mesh, from the centre of mass
  box: T.Box3
  ground: { x: number; z: number; y: number; last: number; n: T.Vector3 }
  ball: number // radius against walls, 0 to skip
  tip: T.Vector3 // where that ball sits
  safe?: T.Vector3
}
type Touch = { b: Bone; r: T.Vector3; n: T.Vector3; speed: number; load: number }
const gravity = 15,
  rate = 1 / 240,
  skin = 0.012, // soft bodies sink a little into the floor
  grip = 0.85

const supports = new WeakMap<object, number[]>()
// The outermost vertices in 26 directions, or 98 for the big round parts. They wrap any suit closely.
function outline(g: T.BufferGeometry, round: boolean) {
  const P = g.getAttribute('position')
  let out = supports.get(P)
  if (out) return out
  out = []
  const ways: number[][] = [],
    seen = new Set<number>(),
    span = round ? [-2, -1, 0, 1, 2] : [-1, 0, 1]
  for (const x of span)
    for (const y of span)
      for (const z of span)
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) === span[span.length - 1]) ways.push([x, y, z])
  for (const [x, y, z] of ways) {
    let best = -1e9,
      at = 0
    for (let i = 0; i < P.count; i++) {
      const k = P.getX(i) * x + P.getY(i) * y + P.getZ(i) * z
      if (k > best) ((best = k), (at = i))
    }
    if (!seen.has(at)) out.push(P.getX(at), P.getY(at), P.getZ(at))
    seen.add(at)
  }
  supports.set(P, out)
  return out
}

const a1 = new T.Vector3(),
  a2 = new T.Vector3(),
  a3 = new T.Vector3(),
  a4 = new T.Vector3(),
  n1 = new T.Vector3(),
  c1 = new T.Vector3(),
  c2 = new T.Vector3(),
  ra = new T.Vector3(),
  rb = new T.Vector3(),
  ta = new T.Vector3(),
  tb = new T.Vector3(),
  q1 = new T.Quaternion(),
  q2 = new T.Quaternion(),
  q3 = new T.Quaternion(),
  q4 = new T.Quaternion()
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

// World inverse inertia times a vector.
const inverse = (b: Bone, v: T.Vector3, out: T.Vector3) =>
  out.copy(v).applyQuaternion(q4.copy(b.q).conjugate()).multiply(b.ii).applyQuaternion(b.q)
function spin(b: Bone, r: T.Vector3, k: number) {
  const { x, y, z, w } = b.q,
    h = k / 2
  b.q
    .set(
      x + h * (r.x * w + r.y * z - r.z * y),
      y + h * (r.y * w + r.z * x - r.x * z),
      z + h * (r.z * w + r.x * y - r.y * x),
      w - h * (r.x * x + r.y * y + r.z * z),
    )
    .normalize()
}
// How easily a spot of the bone moves along n.
const ease = (b: Bone, r: T.Vector3, n: T.Vector3) => {
  c1.crossVectors(r, n)
  return b.im + c1.dot(inverse(b, c1, c2))
}
function shove(b: Bone, r: T.Vector3, n: T.Vector3, k: number) {
  b.p.addScaledVector(n, k * b.im)
  c1.crossVectors(r, n)
  spin(b, inverse(b, c1, c2), k)
}
function kick(b: Bone, r: T.Vector3, n: T.Vector3, k: number) {
  b.v.addScaledVector(n, k * b.im)
  c1.crossVectors(r, n)
  b.w.addScaledVector(inverse(b, c1, c2), k)
}
// Moves spot ra of a and spot rb of b apart along n by `gap`.
function part(a: Bone, ra: T.Vector3, b: Bone, rb: T.Vector3, n: T.Vector3, gap: number) {
  const k = gap / (ease(a, ra, n) + ease(b, rb, n))
  shove(a, ra, n, -k)
  shove(b, rb, n, k)
}
// Closest spots of two segments, as shares of their lengths.
function closest(p: T.Vector3, d: T.Vector3, q: T.Vector3, e: T.Vector3): [number, number] {
  const a = d.dot(d),
    f = e.dot(e),
    b = d.dot(e),
    rx = p.x - q.x,
    ry = p.y - q.y,
    rz = p.z - q.z,
    c = d.x * rx + d.y * ry + d.z * rz,
    g = e.x * rx + e.y * ry + e.z * rz,
    den = a * f - b * b
  let s = den > 1e-8 ? clamp((b * g - c * f) / den, 0, 1) : 0.5,
    t = (b * s + g) / f
  if (t < 0 || t > 1) {
    t = clamp(t, 0, 1)
    s = clamp((b * t - c) / a, 0, 1)
  }
  return [s, t]
}

export class Ragdoll {
  settle = 0
  at: Spot
  private bones: Bone[] = []
  private pairs: { a: Bone; b: Bone; gap: number }[] = []
  private touches: Touch[] = []
  private used = 0
  private age = 0
  private calm = 0
  private ground = 0 // seconds with something on the floor
  private pulled?: { b: Bone; r: T.Vector3; to: T.Vector3; live: boolean }
  private done = false
  private fast = 9
  private fresh = true
  private buckle: number
  constructor(
    private rig: Rig,
    at: Spot & { yaw: number },
    push: Spot,
  ) {
    this.at = { x: at.x, y: at.y, z: at.z }
    rig.weapon?.meshes.forEach((m) => m.removeFromParent())
    rig.weapon = undefined
    rig.blend = undefined
    rig.chest.scale.set(1, 1, 1)
    rig.root.rotation.order = 'YXZ'
    rig.root.position.set(at.x, at.y, at.z)
    rig.root.rotation.y = at.yaw
    const [L, R] = rig.arms,
      [l, r] = rig.legs,
      cone = (x: [number, number], z: [number, number], twist: number): Cone => ({ x, z, twist }),
      elbow: Limit = { hinge: [0.06, 2.35], loose: 0.14 },
      knee: Limit = { hinge: [-2.35, -0.04], loose: 0.06 }
    const hips = this.bone(rig.hips, undefined, 12),
      chest = this.bone(rig.chest, hips, 22, cone([-0.85, 0.32], [-0.36, 0.36], 0.4), 9),
      // Collars and hoods leave a neck less room forward than back.
      head = this.bone(rig.head, chest, 5.5, cone([-0.5, 0.42], [-0.42, 0.42], 0.65), 7),
      upL = this.bone(L.up, chest, 2.8, cone([-0.8, 2.5], [-1.55, 0.22], 0.7), 3.5),
      lowL = this.bone(L.low, upL, 2.4, elbow, 4),
      upR = this.bone(R.up, chest, 2.8, cone([-0.8, 2.5], [-0.22, 1.55], 0.7), 3.5),
      lowR = this.bone(R.low, upR, 2.4, elbow, 4),
      thighL = this.bone(l.up, hips, 8, cone([-0.3, 1.75], [-0.75, 0.12], 0.35), 5),
      shinL = this.bone(l.low, thighL, 5, knee, 4.5),
      thighR = this.bone(r.up, hips, 8, cone([-0.3, 1.75], [-0.12, 0.75], 0.35), 5),
      shinR = this.bone(r.low, thighR, 5, knee, 4.5)
    if (rig.tail) this.bone(rig.tail, hips, 1, cone([-0.9, 0.9], [-0.9, 0.9], 0.3), 6)
    const size = rig.tall / 0.84,
      wide = (b: Bone) => (b.box.max.x - b.box.min.x) * 0.42,
      apart = Math.abs(l.up.position.x - r.up.position.x) * 0.94
    for (const [a, b] of [
      [shinL, shinR],
      [thighL, shinR],
      [thighR, shinL],
      [thighL, thighR],
    ])
      this.pairs.push({ a, b, gap: Math.min(apart, wide(a) + wide(b)) })
    for (const a of [lowL, lowR])
      for (const b of [thighL, thighR]) this.pairs.push({ a, b, gap: wide(b) + 0.045 * size })
    this.pairs.push({ a: lowL, b: lowR, gap: 0.1 * size })
    for (const [b, ball] of [
      [hips, 0.13],
      [chest, 0.15],
      [head, 0.12],
      [lowL, 0.05],
      [lowR, 0.05],
      [shinL, 0.06],
      [shinR, 0.06],
    ] as const) {
      b.ball = ball * size
      if (b === lowL || b === lowR || b === shinL || b === shinR)
        b.tip.set(0, b.box.min.y * 0.85, 0).sub(b.com)
    }
    // Momentum throws the trunk. The head and arms lag, the soles stay behind, and the joints give way at once.
    const share = [0.98, 1.14, 0.86, 0.85, 0.5, 0.85, 0.5, 0.55, 0.14, 0.55, 0.14, 0.7]
    this.bones.forEach((b, i) => b.v.set(push.x, push.y, push.z).multiplyScalar(share[i]))
    const s = Math.sin(at.yaw),
      c = Math.cos(at.yaw),
      ahead = -(push.x * s + push.z * c),
      side = push.x * c - push.z * s
    this.buckle = clamp(ahead * 0.4, -1, 1) || 0.2
    // Nobody falls evenly: one knee goes first and the trunk turns a little.
    const lean = clamp(side, -1, 1) || (rig.a.phase % 1 > 0.5 ? 0.35 : -0.35)
    a1.set(0, 1, 0).applyQuaternion(chest.q)
    chest.w.addScaledVector(a1, -lean * 1.1)
    head.w.addScaledVector(a1, -lean * 1.8)
    this.lean = lean
    this.write(0)
  }
  private lean: number
  private bone(group: T.Object3D, parent: Bone | undefined, mass: number, limit?: Limit, damp = 0) {
    const points: number[] = [],
      box = new T.Box3()
    // Only the body itself: hats, cracks and carried loot do not hold anyone up.
    for (const { mesh } of this.rig.parts)
      if (mesh.parent === group)
        points.push(...outline(mesh.geometry, !parent || group === this.rig.chest || group === this.rig.head))
    if (!points.length) points.push(-0.05, 0, -0.05, 0.05, -0.1, 0.05)
    for (let i = 0; i < points.length; i += 3) box.expandByPoint(a1.fromArray(points, i))
    const com = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3())
    com.z *= 0.6
    for (let i = 0; i < points.length; i++) points[i] -= com.getComponent(i % 3)
    // Thin bones would spin wildly around their own axis, so every axis keeps a share of the largest.
    const i3 = [size.y ** 2 + size.z ** 2, size.x ** 2 + size.z ** 2, size.x ** 2 + size.y ** 2],
      least = Math.max(...i3) * 0.35,
      ii = new T.Vector3(...(i3.map((k) => 12 / (mass * Math.max(k, least))) as [number, number, number]))
    // World pose of the joint, walking down from the root.
    const q = new T.Quaternion(),
      o = new T.Vector3()
    if (parent) {
      q.copy(parent.q).multiply(group.quaternion)
      o.copy(group.position).sub(parent.com).applyQuaternion(parent.q).add(parent.p)
    } else {
      const root = this.rig.root
      q.copy(root.quaternion).multiply(group.quaternion)
      o.copy(group.position).applyQuaternion(root.quaternion).add(root.position)
    }
    const p = com.clone().applyQuaternion(q).add(o)
    const b: Bone = {
      group,
      parent,
      p,
      q,
      op: p.clone(),
      oq: q.clone(),
      v: new T.Vector3(),
      w: new T.Vector3(),
      im: 1 / mass,
      ii,
      si: (ii.x + ii.y + ii.z) / 3,
      com,
      socket: parent ? group.position.clone().sub(parent.com) : new T.Vector3(),
      limit,
      damp,
      points,
      box,
      ground: { x: p.x, z: p.z, y: -1e9, last: p.y + 0.2, n: new T.Vector3(0, 1, 0) },
      ball: 0,
      tip: new T.Vector3(),
    }
    this.bones.push(b)
    return b
  }
  nudge(x: number, y: number, z: number) {
    this.bones.forEach((b, i) => {
      const k = [0.9, 1.1, 1.15, 1.2, 1.3, 1.2, 1.3, 0.85, 0.7, 0.85, 0.7, 1][i]
      b.v.x += x * k
      b.v.y += y * k
      b.v.z += z * k
    })
    this.wake()
  }
  drag(x: number, y: number, z: number) {
    if (this.pulled) {
      const moved = this.pulled.to.distanceToSquared(a1.set(x, y, z))
      this.pulled.to.copy(a1)
      this.pulled.live = true
      if (moved > 4e-6) this.wake()
      return
    }
    // Grab the closer hand.
    const to = new T.Vector3(x, y, z),
      hand = (i: number) => {
        const b = this.bones[i],
          r = new T.Vector3(0, this.rig.arms[i === 4 ? 0 : 1].hand.position.y, 0).sub(b.com)
        return { b, r, to, live: true, d: a1.copy(r).applyQuaternion(b.q).add(b.p).distanceTo(to) }
      },
      l = hand(4),
      r = hand(6)
    this.pulled = l.d < r.d ? l : r
    this.wake()
  }
  shift(dx: number, dy: number, dz: number) {
    for (const b of this.bones) {
      b.p.x += dx
      b.p.y += dy
      b.p.z += dz
      b.safe = undefined
      b.ground.y = -1e9
      b.ground.last += dy
    }
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 0.03) this.wake()
  }
  private wake() {
    this.calm = 0
    this.settle = 0
    this.ground = Math.min(this.ground, 0.4)
  }
  // Yaw of someone whose head points the way this body lies. Crawling off in that direction looks best.
  get heading() {
    a1.set(0, 1, 0).applyQuaternion(this.bones[1].q)
    return Math.atan2(-a1.x, -a1.z)
  }
  update(dt: number, ground: Terrain) {
    if (this.done) return
    dt = clamp(dt, 0, 0.05)
    if (this.settle < 1 && dt > 0) {
      for (const b of this.bones) this.feel(b, ground)
      this.fresh = false
      const n = Math.ceil(dt / rate - 0.01),
        h = dt / n
      for (let i = 0; i < n; i++) this.step(h, ground)
      let fast = 0
      for (const b of this.bones) fast = Math.max(fast, b.v.lengthSq(), b.w.lengthSq() * 0.05)
      this.fast = Math.sqrt(fast)
      this.age += dt
      this.calm = fast < 0.03 && this.used ? this.calm + dt : Math.max(0, this.calm - dt * 2)
      this.settle = this.pulled?.live ? 0 : Math.min(1, this.calm / 0.45)
      if (this.pulled && !this.pulled.live) this.pulled = undefined
      if (this.pulled) this.pulled.live = false
      if (this.settle === 1)
        for (const b of this.bones) {
          b.v.set(0, 0, 0)
          b.w.set(0, 0, 0)
        }
    } else if (this.pulled && !this.pulled.live) this.pulled = undefined
    else if (this.pulled) this.pulled.live = false
    this.write(dt)
  }
  // Floor height and slope below a bone. A tall step counts as a wall, not as a floor to be lifted onto.
  private feel(b: Bone, t: Terrain) {
    const g = b.ground,
      { x, y, z } = b.p,
      top = Math.max(y, g.last) + 0.12, // a fast fall must not skip a thin deck
      f = t.floor(x, top, z)
    g.last = y
    if (!Number.isFinite(f)) return
    if (!this.fresh && g.y > -1e8 && f - g.y > 0.3 && f > y - 0.05) return
    const e = 0.14,
      fx = t.floor(x + e, top, z),
      fz = t.floor(x, top, z + e),
      dx = Math.abs(fx - f) < e * 1.3 ? (fx - f) / e : 0,
      dz = Math.abs(fz - f) < e * 1.3 ? (fz - f) / e : 0
    g.x = x
    g.z = z
    g.y = f
    g.n.set(-dx, 1, -dz).normalize()
  }
  private step(h: number, t: Terrain) {
    const { bones } = this,
      young = Math.max(0, 1 - this.age / 0.55)
    // Muscles switch off: knees fold, and the trunk sags along with the fall.
    if (young > 0) {
      const k = young * h,
        b = this.buckle
      this.give(bones[8], -(48 + this.lean * 22) * k)
      this.give(bones[10], -(48 - this.lean * 22) * k)
      this.give(bones[7], (23 - b * 9 + this.lean * 5) * k)
      this.give(bones[9], (23 - b * 9 - this.lean * 5) * k)
      this.give(bones[1], -(11 + b * 5) * k)
      this.give(bones[2], -(4 + b * 7) * k)
    }
    // Once on the floor the body loses its energy faster and faster, so it always comes to rest.
    const tired = clamp((this.ground - 0.5) / 2.2, 0, 1) ** 2,
      air = Math.exp(-h * (0.06 + tired * 3)),
      turn = Math.exp(-h * (0.5 + tired * 5))
    for (const b of bones) {
      b.v.y -= gravity * h
      b.v.multiplyScalar(air).clampLength(0, 26)
      b.w.multiplyScalar(turn).clampLength(0, 22)
      b.op.copy(b.p)
      b.oq.copy(b.q)
      b.p.addScaledVector(b.v, h)
      spin(b, b.w, h)
    }
    const d = this.pulled
    if (d) {
      ra.copy(d.r).applyQuaternion(d.b.q)
      n1.copy(d.to).sub(d.b.p).sub(ra)
      const l = n1.length()
      if (l > 0.004) {
        n1.divideScalar(l)
        shove(d.b, ra, n1, Math.min(l, 6 * h) / ease(d.b, ra, n1))
      }
    }
    for (const b of bones) if (b.parent) this.hold(b, b.parent)
    this.overlap()
    this.used = 0
    for (const b of bones) this.land(b, h)
    if (t.hit) for (const b of bones) if (b.ball) this.wall(b, t.hit)
    // A second pass over the joints hides the stretch that contacts cause.
    for (let i = bones.length - 1; i > 0; i--) this.socket(bones[i], bones[i].parent!)
    // A body that barely moves keeps its place, whatever the solver still wants to even out.
    const numb = tired * clamp((0.3 - this.fast) / 0.2, 0, 0.9)
    for (const b of bones) {
      if (numb > 0) {
        b.p.lerp(b.op, numb)
        b.q.slerp(b.oq, numb)
      }
      b.v.copy(b.p).sub(b.op).divideScalar(h)
      q1.copy(b.oq).conjugate().premultiply(b.q)
      b.w.set(q1.x, q1.y, q1.z).multiplyScalar((q1.w < 0 ? -2 : 2) / h)
    }
    for (let i = 0; i < this.used; i++) {
      const { b, r, n, speed, load } = this.touches[i]
      const vn = a1.crossVectors(b.w, r).add(b.v).dot(n),
        want = speed < -0.9 ? -speed * 0.16 : 0
      if (vn > want || speed < -0.9) kick(b, r, n, (want - vn) / ease(b, r, n))
      a1.crossVectors(b.w, r).add(b.v)
      a1.addScaledVector(n, -a1.dot(n))
      const slide = a1.length()
      if (slide < 1e-5) continue
      a1.divideScalar(-slide)
      kick(b, r, a1, Math.min(slide / ease(b, r, a1), (load / h) * grip * 0.5))
    }
    // Joints are stiff with flesh and cloth.
    for (const b of bones) {
      const p = b.parent
      if (!p) continue
      const k = 1 - Math.exp(-h * b.damp * (1 + tired * 3)),
        s = b.si + p.si
      a1.copy(b.w).sub(p.w).multiplyScalar(k)
      b.w.addScaledVector(a1, -b.si / s)
      p.w.addScaledVector(a1, p.si / s)
    }
    this.ground = this.used ? this.ground + h : Math.max(0, this.ground - h)
  }
  // Turns a bone around the x axis of its parent and pushes back on the parent.
  private give(b: Bone, k: number) {
    const p = b.parent!
    a1.set(k, 0, 0).applyQuaternion(p.q)
    b.w.addScaledVector(a1, b.si / (b.si + p.si))
    p.w.addScaledVector(a1, -p.si / (b.si + p.si))
  }
  private socket(b: Bone, p: Bone) {
    ra.copy(b.socket).applyQuaternion(p.q)
    rb.copy(b.com).negate().applyQuaternion(b.q)
    n1.copy(p.p).add(ra).sub(b.p).sub(rb)
    const l = n1.length()
    if (l < 1e-6) return
    part(p, ra, b, rb, n1.divideScalar(l), l)
  }
  private hold(b: Bone, p: Bone) {
    this.socket(b, p)
    const m = b.limit
    if (!m) return
    // Relative turn, split into a swing and a twist, then clamped.
    q1.copy(p.q).conjugate().multiply(b.q)
    if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w)
    let soft = 0.6
    if ('hinge' in m) {
      let a = 2 * Math.atan2(q1.x, q1.w)
      if (a > Math.PI) a -= Math.PI * 2
      q2.set(Math.sin(a / 2), 0, 0, Math.cos(a / 2))
      q3.copy(q1).multiply(q2.conjugate())
      const s = Math.hypot(q3.y, q3.z),
        most = Math.sin(m.loose / 2),
        k = s > most ? most / s : 1
      q3.set(0, q3.y * k, q3.z * k, Math.sqrt(Math.max(0, 1 - (s * k) ** 2)))
      a = clamp(a, ...m.hinge)
      q3.multiply(q2.set(Math.sin(a / 2), 0, 0, Math.cos(a / 2)))
      soft = 0.85
    } else {
      let a = 2 * Math.atan2(q1.y, q1.w)
      if (a > Math.PI) a -= Math.PI * 2
      q2.set(0, Math.sin(a / 2), 0, Math.cos(a / 2))
      q3.copy(q1).multiply(q2.conjugate())
      if (q3.w < 0) q3.set(-q3.x, -q3.y, -q3.z, -q3.w)
      const s = Math.hypot(q3.x, q3.z),
        angle = 2 * Math.atan2(s, q3.w),
        ux = s > 1e-6 ? q3.x / s : 0,
        uz = s > 1e-6 ? q3.z / s : 0,
        over = Math.hypot((angle * ux) / m.x[ux > 0 ? 1 : 0], (angle * uz) / m.z[uz > 0 ? 1 : 0]),
        to = over > 1 ? angle / over : angle
      q3.set(ux * Math.sin(to / 2), 0, uz * Math.sin(to / 2), Math.cos(to / 2))
      a = clamp(a, -m.twist, m.twist)
      q3.multiply(q2.set(0, Math.sin(a / 2), 0, Math.cos(a / 2)))
    }
    q3.multiply(q1.conjugate())
    a1.set(q3.x, q3.y, q3.z)
      .multiplyScalar(q3.w < 0 ? -2 : 2)
      .applyQuaternion(p.q)
    const l = a1.length()
    if (l < 1e-5) return
    a2.copy(a1).divideScalar(l)
    const k = (soft * l) / (a2.dot(inverse(b, a2, c1)) + a2.dot(inverse(p, a2, c2)))
    spin(b, inverse(b, a2, c1), k)
    spin(p, inverse(p, a2, c1), -k)
  }
  private overlap() {
    for (const { a, b, gap } of this.pairs) {
      // Bones run from the joint to the far end of the mesh.
      a1.copy(a.com).negate().applyQuaternion(a.q)
      a2.set(0, a.box.min.y * 0.9, 0).applyQuaternion(a.q)
      a3.copy(b.com).negate().applyQuaternion(b.q)
      a4.set(0, b.box.min.y * 0.9, 0).applyQuaternion(b.q)
      const [s, t] = closest(ta.copy(a.p).add(a1), a2, tb.copy(b.p).add(a3), a4)
      ra.copy(a1).addScaledVector(a2, s)
      rb.copy(a3).addScaledVector(a4, t)
      n1.copy(b.p).add(rb).sub(a.p).sub(ra)
      const l = n1.length()
      if (l >= gap) continue
      if (l < 1e-4) n1.set(1, 0, 0).applyQuaternion(this.bones[0].q)
      else n1.divideScalar(l)
      part(a, ra, b, rb, n1, (gap - l) * 0.5)
    }
    const [hips, chest, head] = this.bones
    for (const i of [4, 6]) {
      const b = this.bones[i]
      for (const along of [0, 0.5, 0.95]) {
        rb.set(0, b.box.min.y * along, 0)
          .sub(b.com)
          .applyQuaternion(b.q)
        for (const body of [chest, hips]) {
          // The trunk is an upright oval column in its own frame.
          const { min, max } = body.box,
            e = a1.copy(b.p).add(rb).sub(body.p).applyQuaternion(q1.copy(body.q).conjugate()).add(body.com)
          if (e.y < min.y || e.y > max.y * 0.84) continue
          const mid = (min.z + max.z) / 2,
            x = e.x / (max.x * 0.9 + 0.035),
            z = (e.z - mid) / ((max.z - min.z) * 0.46 + 0.035),
            l = Math.hypot(x, z)
          if (l >= 1 || l < 1e-3) continue
          a2.set(e.x, 0, e.z - mid)
          const gap = a2.length() * (1 / l - 1)
          n1.copy(a2).normalize().applyQuaternion(body.q)
          ra.copy(e).sub(body.com).applyQuaternion(body.q)
          part(body, ra, b, rb, n1, Math.min(0.03, gap * 0.4))
        }
        if (!along) continue
        ra.copy(head.box.getCenter(a1)).sub(head.com).applyQuaternion(head.q)
        n1.copy(b.p).add(rb).sub(head.p).sub(ra)
        const l = n1.length(),
          r = (head.box.max.x - head.box.min.x) * 0.46 + 0.04
        if (l < r && l > 1e-3) part(head, ra, b, rb, n1.divideScalar(l), Math.min(0.03, (r - l) * 0.4))
      }
    }
  }
  private land(b: Bone, h: number) {
    const g = b.ground,
      n = g.n,
      P = b.points
    for (let i = 0; i < P.length; i += 3) {
      ra.set(P[i], P[i + 1], P[i + 2]).applyQuaternion(b.q)
      const deep = (g.x - b.p.x - ra.x) * n.x + (g.y - b.p.y - ra.y) * n.y + (g.z - b.p.z - ra.z) * n.z - skin
      if (deep <= 0) continue
      const k = Math.min(deep, 0.04) / ease(b, ra, n)
      shove(b, ra, n, k)
      // Friction takes back the sideways slip of this substep, up to what the load allows.
      a1.set(P[i], P[i + 1], P[i + 2])
        .applyQuaternion(b.oq)
        .add(b.op)
      a2.set(P[i], P[i + 1], P[i + 2])
        .applyQuaternion(b.q)
        .add(b.p)
        .sub(a1)
      a2.addScaledVector(n, -a2.dot(n))
      const slip = a2.length()
      if (slip > 1e-7) {
        a2.divideScalar(-slip)
        shove(b, ra, a2, Math.min(slip / ease(b, ra, a2), k * grip))
      }
      const t = (this.touches[this.used] ??= { b, r: new T.Vector3(), n: new T.Vector3(), speed: 0, load: 0 })
      this.used++
      t.b = b
      t.load = k
      t.r.copy(ra)
      t.n.copy(n)
      t.speed = a3.crossVectors(b.w, ra).add(b.v).dot(n) + gravity * h
    }
  }
  private wall(b: Bone, hit: NonNullable<Terrain['hit']>) {
    rb.copy(b.tip).applyQuaternion(b.q)
    a1.copy(b.p).add(rb)
    if (b.safe && a1.distanceToSquared(b.safe) < 4e-4) return
    if (!hit(a1.x, a1.y, a1.z, b.ball)) {
      if (b.safe) b.safe.copy(a1)
      else b.safe = a1.clone()
      return
    }
    if (!b.safe) return
    // Slide along whichever side is still free.
    const s = b.safe,
      x = hit(a1.x, a1.y, s.z, b.ball),
      z = hit(s.x, a1.y, a1.z, b.ball)
    a2.set(x ? s.x - a1.x : 0, 0, z || !x ? s.z - a1.z : 0)
    if (x && !z) a2.z = 0
    const l = a2.length()
    if (l > 0.6) b.safe = undefined
    else if (l > 1e-5) shove(b, rb, a2.divideScalar(l), l / ease(b, rb, a2))
  }
  private write(dt: number) {
    const { rig, bones } = this,
      root = rig.root,
      hips = bones[0]
    a1.copy(hips.com).negate().applyQuaternion(hips.q).add(hips.p)
    this.at.x = a1.x
    this.at.y = a1.y
    this.at.z = a1.z
    const floor = hips.ground.y
    root.position.set(a1.x, clamp(floor, a1.y - rig.tall, a1.y), a1.z)
    root.rotation.x = root.rotation.z = 0
    q1.copy(root.quaternion).conjugate()
    rig.hips.position.copy(a1.sub(root.position).applyQuaternion(q1))
    rig.hips.quaternion.copy(q1).multiply(hips.q)
    for (const b of bones) if (b.parent) b.group.quaternion.copy(b.parent.q).conjugate().multiply(b.q)
    const k = 1 - Math.exp(-dt * 7)
    rig.skirt.forEach((g, i) => {
      const thigh = rig.legs[i].up.rotation.x
      g.rotation.x += (clamp(thigh * 0.55, -0.35, 1) - g.rotation.x) * k
      g.rotation.z += ((i ? 0.08 : -0.08) - g.rotation.z) * k
      g.scale.z += (0.8 - g.scale.z) * k
    })
    const f = rig.face
    f.lids.rotation.x += (-0.62 - f.lids.rotation.x) * k
    f.mouth.scale.y += (0.3 - f.mouth.scale.y) * k
    if (f.teeth) f.teeth.visible = false
    rig.a.hurt = 0
    flicker(rig, (this.clock += dt))
  }
  private clock = 0
  stop() {
    if (this.done) return
    this.done = true
    const { rig } = this
    for (const g of rig.skirt) g.scale.z = 1
    rig.blend = { t: 0, from: pose(rig), pure: [] }
    // Lying bodies continue from the crawl, a body caught upright from its feet.
    a1.set(0, 1, 0).applyQuaternion(this.bones[1].q)
    rig.a.fall = a1.y > 0.75 ? 0 : 1
    rig.a.speed = 0
  }
}

// ---- Handing a rig back to its animation ----
type Turn = { p: T.Vector3; q: T.Quaternion }[]
export type Blend = { t: number; from: Turn; pure: T.Euler[] }
const joints = (r: Rig) => [
  r.hips,
  r.chest,
  r.head,
  ...r.arms.flatMap((a) => [a.up, a.low]),
  ...r.legs.flatMap((l) => [l.up, l.low]),
  ...(r.tail ? [r.tail] : []),
]
const spare = new T.Vector3(),
  turned = new T.Quaternion()
// The hips are kept in the world, so the root may jump to the player at any time.
function pose(r: Rig): Turn {
  return joints(r).map((g, i) =>
    i
      ? { p: g.position.clone(), q: g.quaternion.clone() }
      : {
          p: g.position.clone().applyQuaternion(r.root.quaternion).add(r.root.position),
          q: r.root.quaternion.clone().multiply(g.quaternion),
        },
  )
}
// animate() eases from its own last angles, so the blended ones are swapped out while it runs.
export function beforeBlend(r: Rig) {
  const b = r.blend
  if (!b) return
  joints(r).forEach((g, i) => (b.pure[i] ? g.rotation.copy(b.pure[i]) : g.rotation.set(0, 0, 0)))
}
// Between two lying poses a body rolls over and turns on the floor. A plain slerp would sit it up.
const lean = (q: T.Quaternion) => {
  a1.set(0, 1, 0).applyQuaternion(q)
  const yaw = Math.atan2(-a1.x, -a1.z),
    pitch = -Math.acos(clamp(a1.y, -1, 1))
  q3.setFromEuler(tip.set(pitch, yaw, 0))
    .conjugate()
    .multiply(q)
  return [yaw, pitch, 2 * Math.atan2(q3.y, q3.w)]
}
const tip = new T.Euler(0, 0, 0, 'YXZ')
function roll(from: T.Quaternion, to: T.Quaternion, k: number) {
  const a = lean(from),
    b = lean(to)
  if (a[1] > -0.7 || b[1] > -0.7) return q2.slerpQuaternions(from, to, k)
  const [yaw, pitch, turn] = a.map((v, i) => {
    const d = b[i] - v
    return v + Math.atan2(Math.sin(d), Math.cos(d)) * k
  })
  q3.set(0, Math.sin(turn / 2), 0, Math.cos(turn / 2))
  return q2.setFromEuler(tip.set(pitch, yaw, 0)).multiply(q3)
}
export function afterBlend(r: Rig, dt: number, seconds = 0.8) {
  const b = r.blend
  if (!b) return
  b.t += dt / seconds
  if (b.t >= 1) {
    r.blend = undefined
    return
  }
  const k = b.t * b.t * (3 - 2 * b.t)
  joints(r).forEach((g, i) => {
    ;(b.pure[i] ??= new T.Euler()).copy(g.rotation)
    if (i) g.quaternion.slerpQuaternions(b.from[i].q, turned.copy(g.quaternion), k)
    else {
      const root = r.root.quaternion
      spare.copy(g.position).applyQuaternion(root).add(r.root.position)
      // A correction from the server moves the body at once, the rest eases.
      if (spare.distanceToSquared(b.from[0].p) > 4) b.from[0].p.copy(spare)
      spare.lerpVectors(b.from[0].p, spare, k).sub(r.root.position)
      turned.copy(root).multiply(g.quaternion)
      const back = q1.copy(root).conjugate()
      g.quaternion.copy(back).multiply(roll(b.from[0].q, turned, k))
      // Rolling over a shoulder takes a little height.
      spare.y += Math.sin(k * Math.PI) * r.belly * 0.5 * Math.min(1, b.from[0].q.angleTo(turned) / 2)
      g.position.copy(spare.applyQuaternion(back))
    }
  })
}

// The short-circuiting suit lamp: long gaps, then a stutter.
export function flicker(r: Rig, t: number) {
  if (!r.scars || r.torn <= 0.7) return
  const beat = Math.sin(t * 1.9) + Math.sin(t * 3.1 + 1)
  r.scars.lamp.visible = beat > 0.9 || (beat > -0.4 && Math.sin(t * 47) * Math.sin(t * 31) > 0.1)
}
