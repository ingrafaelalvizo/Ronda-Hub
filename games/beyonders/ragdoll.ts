// Limp bodies. Eighteen points and distance limits, solved with position based dynamics in world space, then read back as
// bones. A small pool is reused, nothing is allocated while bodies fall, and a settled body costs nothing.
import * as T from 'three'
import type { Terrain } from './field'
import { B, body } from './rig'

const { clamp } = T.MathUtils
export const J = {
  hipL: 0,
  hipR: 1,
  spine: 2,
  shL: 3,
  shR: 4,
  head: 5,
  elL: 6,
  haL: 7,
  elR: 8,
  haR: 9,
  knL: 10,
  anL: 11,
  toL: 12,
  knR: 13,
  anR: 14,
  toR: 15,
  exL: 16, // shoulder ends of arms that came off
  exR: 17,
} as const
export const points = 18
const gravity = 12.5,
  rate = 1 / 120,
  rounds = 8,
  most = 10
// Thickness against the floor and how easily each point moves.
const thick = [
    0.11, 0.11, 0.1, 0.085, 0.085, 0.105, 0.06, 0.055, 0.06, 0.055, 0.065, 0.062, 0.035, 0.065, 0.062, 0.035,
    0.06, 0.06,
  ],
  light = [0.55, 0.55, 0.55, 0.65, 0.65, 0.95, 1.5, 2, 1.5, 2, 1.05, 1.5, 2.6, 1.05, 1.5, 2.6, 1.6, 1.6]
const spineY = 1.125,
  headY = body.neck + 0.13

const trips: [number, number][] = [
  [3, 1.7],
  [4, 1.5],
  [5, 2],
  [2, 0.9],
  [11, -1.6],
  [14, -1.6],
  [10, -0.6],
  [13, -0.6],
]

// ---- The world around ---- Crowd keeps this up to date, so any avatar can fall without knowing about the map.
type Shock = {
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  r: number
  at: number
  n: number
}
export const physics = {
  terrain: undefined as Terrain | undefined,
  time: 0,
  count: 0,
  shocks: Array.from({ length: 16 }, (): Shock => ({
    x: 0,
    y: 0,
    z: 0,
    dx: 0,
    dy: 0,
    dz: 0,
    r: 0,
    at: -99,
    n: 0,
  })),
  floor(x: number, z: number, y: number) {
    return this.terrain ? this.terrain.floor(x, z, y) : 0
  },
  // A hit with a direction, or a blast with a radius.
  shock(x: number, y: number, z: number, dx: number, dy: number, dz: number, r = 0) {
    const s = this.shocks[this.count++ % this.shocks.length]
    s.x = x
    s.y = y
    s.z = z
    s.dx = dx
    s.dy = dy
    s.dz = dz
    s.r = r
    s.at = this.time
    s.n = this.count
  },
  // The latest shock that could have hit somebody standing at this place.
  near(x: number, y: number, z: number, after = 0, age = 0.5) {
    let best: Shock | undefined
    for (const s of this.shocks) {
      if (s.n <= after || this.time - s.at > age) continue
      const reach = s.r ? s.r + 1 : 1.7
      if (Math.hypot(s.x - x, s.z - z) > reach || Math.abs(s.y - y - 0.9) > (s.r || 1.6)) continue
      if (!best || (s.r ? 1 : 0) > (best.r ? 1 : 0) || (!s.r === !best.r && s.n > best.n)) best = s
    }
    return best
  },
}

export type Limp = { pos: T.Vector3[]; quat: T.Quaternion[] }
const V = () => new T.Vector3()
const ax = V(),
  ay = V(),
  az = V(),
  bx = V(),
  a = V(),
  b = V(),
  c = V(),
  d = V(),
  pole = V(),
  ahead = V(),
  m4 = new T.Matrix4(),
  q1 = new T.Quaternion(),
  q2 = new T.Quaternion(),
  chestQ = new T.Quaternion(),
  hipsQ = new T.Quaternion()
const basis = (x: T.Vector3, y: T.Vector3, z: T.Vector3, out: T.Quaternion) =>
  out.setFromRotationMatrix(m4.makeBasis(x, y, z))

const at = (p: Float64Array, i: number, v: T.Vector3) => v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])
function move(p: Float64Array, i: number, v: T.Vector3, n: number) {
  p[i * 3] += v.x * n
  p[i * 3 + 1] += v.y * n
  p[i * 3 + 2] += v.z * n
}
export class Ragdoll {
  p = new Float64Array(points * 3)
  q = new Float64Array(points * 3) // where each point was one step ago
  awake = false
  age = 0
  knocks = 0 // how hard it just hit the floor, for sound and dust
  private still = 0
  private left = 0
  private n = 0
  private ia = new Uint8Array(72)
  private ib = new Uint8Array(72)
  private lo = new Float64Array(72)
  private hi = new Float64Array(72)
  private give = new Float64Array(72)
  private ground = new Float64Array(points)
  private seenX = new Float64Array(points)
  private seenZ = new Float64Array(points)
  // Walls as planes: a point with a normal may not go below `edge` along it.
  private wallX = new Float64Array(points)
  private wallZ = new Float64Array(points)
  private edge = new Float64Array(points)
  private turn = 0
  private lift = 1 // fastest way up, more after a blast
  private k = 1
  private wide = 1
  private pack = 0
  private loose = 0 // 1 head, 2 left arm, 4 right arm
  private roll = new T.Quaternion()
  private seen = 0 // shocks that already pushed this body
  private homeX = 0
  private homeZ = 0
  private link(i: number, j: number, lo: number, hi = lo, give = 1) {
    const n = this.n++
    this.ia[n] = i
    this.ib[n] = j
    this.lo[n] = lo * this.k
    this.hi[n] = hi * this.k
    this.give[n] = give
  }
  // `now` holds the points in world space, `was` the same points `dt` seconds ago.
  start(
    now: ArrayLike<number>,
    was: ArrayLike<number>,
    dt: number,
    o: { k: number; wide: number; pack?: number; loose?: number },
  ) {
    this.k = o.k
    this.wide = o.wide
    this.pack = o.pack ?? 0
    this.loose = o.loose ?? 0
    this.n = this.age = this.still = this.left = this.knocks = 0
    this.awake = true
    this.lift = 1
    this.seen = physics.count
    const { p, q } = this,
      sh = body.shoulderX * o.wide,
      rise = body.shoulder - spineY,
      long = body.shoulder - body.hip
    for (let i = 0; i < points * 3; i++) {
      p[i] = now[i]
      // Limbs of a running man are fast. Nobody flies apart because of it.
      q[i] = p[i] - clamp((now[i] - was[i]) / Math.max(dt, 1e-3), -4.5, 4.5) * rate
    }
    this.homeX = (p[0] + p[3]) / 2
    this.homeZ = (p[2] + p[5]) / 2
    for (let i = 0; i < points; i++) {
      this.ground[i] = physics.floor(p[i * 3], p[i * 3 + 2], p[i * 3 + 1])
      this.seenX[i] = p[i * 3]
      this.seenZ[i] = p[i * 3 + 2]
      this.wallX[i] = this.wallZ[i] = 0
    }
    const hip = Math.hypot(body.hipX, spineY - body.hip),
      top = Math.hypot(sh, rise)
    this.link(J.hipL, J.hipR, body.hipX * 2)
    this.link(J.shL, J.shR, sh * 2)
    for (const s of [0, 1]) {
      const H = J.hipL + s,
        S = J.shL + s,
        root = o.loose && o.loose & (s ? 4 : 2) ? J.exL + s : S,
        E = s ? J.elR : J.elL,
        A = E + 1,
        K = s ? J.knR : J.knL,
        N = K + 1,
        O = K + 2
      this.link(H, J.spine, hip)
      this.link(S, J.spine, top)
      const same = Math.hypot(sh - body.hipX, long),
        cross = Math.hypot(sh + body.hipX, long)
      this.link(H, S, same * 0.7, same * 1.02)
      this.link(H, J.shR - s, cross * 0.86, cross * 1.02)
      this.link(root, E, body.upper)
      this.link(E, A, body.fore)
      this.link(root, A, 0.19, body.upper + body.fore)
      this.link(H, K, body.thigh)
      this.link(K, N, body.shin)
      this.link(H, N, 0.33, body.thigh + body.shin)
      this.link(N, O, 0.17)
      this.link(K, O, 0.47, 0.575, 0.7)
      // Soft parts do not pass through each other.
      if (root === S) {
        this.link(A, J.spine, 0.17, 9, 0.5)
        this.link(E, J.spine, 0.23, 9, 0.5)
        this.link(A, H, 0.14, 9, 0.5)
        this.link(A, J.head, 0.19, 9, 0.5)
        this.link(E, J.head, 0.2, 9, 0.5)
      } else this.link(S, root, 0.16, 9, 0.5)
      this.link(K, J.spine, 0.34, 9, 0.6)
      this.link(K, S, 0.3, 9, 0.5)
      if (!(this.loose & 1))
        this.link(
          J.head,
          S,
          Math.hypot(sh, headY - body.shoulder) * 0.87,
          Math.hypot(sh, headY - body.shoulder) * 1.1,
          0.6,
        )
    }
    if (!(this.loose & 1)) this.link(J.head, J.spine, (headY - spineY) * 0.84, headY - spineY)
    this.link(J.knL, J.knR, 0.13, 9, 0.6)
    this.link(J.anL, J.anR, 0.11, 9, 0.6)
    if (this.loose & 1) this.roll.identity()
    for (const s of [0, 1])
      if (this.loose & (s ? 4 : 2)) {
        // Arms that come off get a kick of their own.
        for (const i of [J.exL + s, s ? J.elR : J.elL, s ? J.haR : J.haL]) {
          this.q[i * 3 + 1] -= 1.6 * rate
          this.q[i * 3] -= (this.p[i * 3] - this.p[J.spine * 3]) * 4 * rate
          this.q[i * 3 + 2] -= (this.p[i * 3 + 2] - this.p[J.spine * 3 + 2]) * 4 * rate
        }
      }
    if (this.loose & 1) this.q[J.head * 3 + 1] -= 2.6 * rate
  }
  // Velocity for the whole body, and more for the points near the hit.
  push(x: number, y: number, z: number, vx: number, vy: number, vz: number, all = 0.3, reach = 0.42) {
    for (let i = 0; i < points; i++) {
      const n = i * 3,
        far = Math.hypot(this.p[n] - x, this.p[n + 1] - y, this.p[n + 2] - z),
        k = (all + (1 - all) * Math.exp(-((far / reach) ** 2))) * rate
      this.q[n] -= vx * k
      this.q[n + 1] -= vy * k
      this.q[n + 2] -= vz * k
    }
    this.still = 0
  }
  // The strength leaves the legs: knees go forward, one before the other, and the hips drop.
  buckle(fx: number, fz: number, k: number) {
    const first = Math.random() < 0.5 ? J.knL : J.knR
    for (const i of [J.knL, J.knR]) {
      const v = (i === first ? 3.4 : 2.2) * k * rate
      this.q[i * 3] -= fx * v
      this.q[i * 3 + 2] -= fz * v
    }
    for (const i of [J.hipL, J.hipR, J.spine]) this.q[i * 3 + 1] += 1.1 * k * rate
    for (const i of [J.shL, J.shR, J.head]) {
      this.q[i * 3] -= fx * 0.5 * k * rate
      this.q[i * 3 + 2] -= fz * 0.5 * k * rate
    }
  }
  // A runner trips: the feet stay behind and the chest goes on.
  trip(dx: number, dz: number) {
    for (const [i, v] of trips) {
      this.q[i * 3] -= dx * v * rate
      this.q[i * 3 + 2] -= dz * v * rate
    }
  }
  private feel() {
    const x = this.p[J.spine * 3],
      y = this.p[J.spine * 3 + 1],
      z = this.p[J.spine * 3 + 2],
      s = physics.near(x, y - 0.7, z, this.seen, 0.4)
    if (!s) return false
    this.seen = s.n
    this.take(s)
    return true
  }
  take(s: Shock) {
    const x = this.p[J.spine * 3],
      y = this.p[J.spine * 3 + 1],
      z = this.p[J.spine * 3 + 2]
    if (s.r) {
      const dx = x - s.x,
        dz = z - s.z,
        l = Math.hypot(dx, dz) || 1,
        f = clamp(1.15 - l / (s.r + 1), 0.25, 1)
      this.lift = 4.5
      this.push(x, y - 0.25, z, (dx / l) * 5.4 * f, 4.6 * f, (dz / l) * 5.4 * f, 0.72, 0.5)
    } else this.push(s.x, s.y, s.z, s.dx * 4.6, s.dy * 3 + 0.3, s.dz * 4.6, 0.2)
  }
  // Without a known hit the body still needs a way to fall.
  strike(x: number, y: number, z: number, dx: number, dz: number) {
    const s = physics.near(x, y, z)
    if (s) {
      this.seen = Math.max(this.seen, s.n)
      this.take(s)
    } else this.push(x, y + 1.3, z, dx * 2.4, 0.2, dz * 2.4, 0.25, 0.5)
  }
  // Joint limits change places, hardly speeds. Otherwise a tumbling body would gain energy from its own knees.
  private nudge(i: number, v: T.Vector3, n: number) {
    // A body still struggling after a few seconds is jammed between a joint and the floor. Let the joint give.
    n *= Math.max(0, 1 - Math.max(0, this.age - 3.5))
    move(this.p, i, v, n)
    move(this.q, i, v, n * 0.8)
  }
  // Points that sank into a limit on the wrong side of a joint are pushed back.
  private limits() {
    const { p } = this
    // Pelvis: x to the right, y up the spine, z to the back.
    at(p, J.hipL, a)
    at(p, J.hipR, b)
    ax.subVectors(b, a).normalize()
    at(p, J.spine, ay).addScaledVector(a, -0.5).addScaledVector(b, -0.5)
    az.crossVectors(ax, ay).normalize()
    for (const s of [0, 1]) {
      const H = J.hipL + s,
        K = s ? J.knR : J.knL,
        out = s ? 1 : -1
      at(p, H, a)
      at(p, K, b)
      at(p, K + 1, c)
      // Thighs swing far to the front, little to the back and not across.
      d.subVectors(b, a)
      const back = d.dot(az) - 0.42 * body.thigh * this.k,
        over = -d.dot(ax) * out - 0.3 * body.thigh * this.k,
        side = d.dot(ax) * out - 0.72 * body.thigh * this.k
      if (back > 0) (this.nudge(K, az, -back * 0.5), this.nudge(H, az, back * 0.25))
      if (over > 0) this.nudge(K, ax, over * 0.5 * out)
      if (side > 0) this.nudge(K, ax, -side * 0.5 * out)
      // Knees only fold backwards: the shin may not pass in front of the thigh.
      bx.subVectors(c, b)
      d.cross(bx)
      const wrong = d.dot(ax) / (body.thigh * body.shin * this.k * this.k)
      if (wrong > 0.02) {
        pole.addVectors(a, c).multiplyScalar(0.5).sub(b) // from the knee to the line between hip and ankle
        const n = Math.min(1, wrong * 2.2) * 0.6
        this.nudge(K, pole, n)
        this.nudge(K + 1, pole, -n * 0.5)
        this.nudge(H, pole, -n * 0.25)
      }
    }
    // Chest
    at(p, J.shL, a)
    at(p, J.shR, b)
    ax.subVectors(b, a).normalize()
    c.addVectors(a, b).multiplyScalar(0.5)
    at(p, J.spine, d)
    ay.subVectors(c, d)
    az.crossVectors(ax, ay).normalize()
    // The back bends forward much more than backward.
    pole.set((p[0] + p[3]) / 2, (p[1] + p[4]) / 2, (p[2] + p[5]) / 2)
    ahead.addVectors(pole, c).multiplyScalar(0.5).sub(d)
    const arch = ahead.dot(az) - 0.05 * this.k
    if (arch > 0) this.nudge(J.spine, az, arch * 0.6)
    if (!(this.loose & 1)) {
      at(p, J.head, d).sub(c)
      const tilt = d.dot(az) - 0.1 * this.k,
        sag = -d.dot(az) - 0.16 * this.k
      if (tilt > 0) this.nudge(J.head, az, -tilt * 0.5)
      if (sag > 0) this.nudge(J.head, az, sag * 0.5)
    }
    for (const s of [0, 1]) {
      if (this.loose & (s ? 4 : 2)) continue
      const E = s ? J.elR : J.elL,
        out = s ? 1 : -1
      at(p, J.shL + s, a)
      at(p, E, b)
      d.subVectors(b, a)
      const back = d.dot(az) - 0.62 * body.upper * this.k,
        over = -d.dot(ax) * out - 0.35 * body.upper * this.k
      if (back > 0) this.nudge(E, az, -back * 0.5)
      if (over > 0) this.nudge(E, ax, over * 0.5 * out)
    }
  }
  private solve() {
    const { p, q, ia, ib, lo, hi, give, n } = this
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < n; i++) {
        const A = ia[i] * 3,
          C = ib[i] * 3,
          x = p[C] - p[A],
          y = p[C + 1] - p[A + 1],
          z = p[C + 2] - p[A + 2],
          l = Math.sqrt(x * x + y * y + z * z) || 1e-6,
          to = l < lo[i] ? lo[i] : l > hi[i] ? hi[i] : l
        if (to === l) continue
        const wa = light[ia[i]],
          wb = light[ib[i]],
          f = (((l - to) / l) * give[i]) / (wa + wb)
        p[A] += x * f * wa
        p[A + 1] += y * f * wa
        p[A + 2] += z * f * wa
        p[C] -= x * f * wb
        p[C + 1] -= y * f * wb
        p[C + 2] -= z * f * wb
      }
      if (r % 3 === 1) this.limits()
      // Floor and friction. Loads on a point raise its grip.
      const back = this.pack && this.facing()
      for (let i = 0; i < points; i++) {
        if (this.wallX[i] || this.wallZ[i]) {
          const past = this.edge[i] - p[i * 3] * this.wallX[i] - p[i * 3 + 2] * this.wallZ[i]
          if (past > 0) {
            p[i * 3] += this.wallX[i] * past
            p[i * 3 + 2] += this.wallZ[i] * past
          }
        }
        const y = i * 3 + 1,
          low = this.ground[i] + (thick[i] + (back && i >= 2 && i <= 4 ? back : 0)) * this.k,
          deep = low - p[y]
        if (deep <= 0) continue
        p[y] += deep
        const dx = p[y - 1] - q[y - 1],
          dz = p[y + 1] - q[y + 1],
          slip = Math.sqrt(dx * dx + dz * dz)
        if (slip < 1e-9) continue
        const hold = Math.min(1, (deep * 0.75 + 0.00035) / slip)
        p[y - 1] -= dx * hold
        p[y + 1] -= dz * hold
      }
    }
  }
  // Extra thickness while the pack is between the back and the floor.
  private facing() {
    const { p } = this
    ax.set(p[12] - p[9], p[13] - p[10], p[14] - p[11])
    ay.set((p[12] + p[9]) / 2 - p[6], (p[13] + p[10]) / 2 - p[7], (p[14] + p[11]) / 2 - p[8])
    az.crossVectors(ax, ay).normalize()
    return Math.max(0, -az.y) * this.pack
  }
  private walls() {
    const t = physics.terrain,
      { p, q } = this
    let soft = 1
    // Half of the points per frame.
    this.turn ^= 1
    for (let i = this.turn; i < points; i += 2) {
      const n = i * 3
      if (Math.abs(p[n] - this.seenX[i]) + Math.abs(p[n + 2] - this.seenZ[i]) < 0.004) continue
      let dx = 0,
        dz = 0
      if (t) {
        a.set(this.seenX[i], p[n + 1] - 0.42, this.seenZ[i])
        b.set(p[n], 0, p[n + 2])
        const to = t.slide(a, b, i === J.spine ? 0.14 : 0.08, 0.5)
        dx = to.x - p[n]
        dz = to.z - p[n + 2]
        // Too far means the limb already stuck inside something. Leave it alone.
        if (dx * dx + dz * dz > 0.09) dx = dz = 0
      }
      let y = physics.floor(p[n] + dx, p[n + 2] + dz, p[n + 1])
      // A surface far above the point is the side of something, not a floor.
      if (y > p[n + 1] + 0.12 && y > this.ground[i] + 0.12) {
        dx = this.seenX[i] - p[n]
        dz = this.seenZ[i] - p[n + 2]
        y = this.ground[i]
      }
      const l = Math.hypot(dx, dz)
      if (l > 1e-5) {
        // Flesh does not bounce: the first touch eats most of the speed.
        if (!this.wallX[i] && !this.wallZ[i]) soft = Math.min(soft, 0.62)
        this.wallX[i] = dx / l
        this.wallZ[i] = dz / l
        this.edge[i] = ((p[n] + dx) * dx + (p[n + 2] + dz) * dz) / l
      } else this.wallX[i] = this.wallZ[i] = 0
      this.ground[i] = y
      this.seenX[i] = p[n] + dx
      this.seenZ[i] = p[n + 2] + dz
    }
    if (soft < 1) for (let i = 0; i < points * 3; i++) q[i] = p[i] - (p[i] - q[i]) * soft
  }
  step(dt: number) {
    if (!this.awake) return
    this.age += dt
    this.knocks = 0
    this.feel()
    this.left = Math.min(this.left + dt, 0.075)
    const { p, q } = this
    let fast = 0
    while (this.left >= rate) {
      this.left -= rate
      const drag = this.age > 1.5 ? 0.95 : 0.996
      let drop = 0,
        mx = 0,
        my = 0,
        mz = 0
      fast = 0
      for (let i = 0; i < 18; i += 3) {
        mx += (p[i] - q[i]) / 6
        my += (p[i + 1] - q[i + 1]) / 6
        mz += (p[i + 2] - q[i + 2]) / 6
      }
      for (let i = 0; i < points * 3; i += 3) {
        let x = (p[i] - q[i]) * drag,
          y = (p[i + 1] - q[i + 1]) * drag,
          z = (p[i + 2] - q[i + 2]) * drag
        // Muscles and cloth damp what moves against the trunk.
        if (!this.loose) {
          const calm = this.age < 0.5 ? 0.045 : 0.022
          x += (mx - x) * calm
          y += (my - y) * calm * 0.55
          z += (mz - z) * calm
        }
        const v = Math.sqrt(x * x + y * y + z * z),
          cap = 9 * rate
        if (v > cap) {
          x *= cap / v
          y *= cap / v
          z *= cap / v
        }
        if (y > this.lift * rate) y = this.lift * rate
        drop = Math.min(drop, i < 18 ? y : 0)
        q[i] = p[i]
        q[i + 1] = p[i + 1]
        q[i + 2] = p[i + 2]
        p[i] += x
        // What is still up comes down, so nobody rests on the neck or stays on the knees.
        const over = p[i + 1] - this.ground[i / 3] - (i < 18 ? 0.17 : 0.3) * this.k,
          high = this.age > 0.3 && over > 0 ? 1 + Math.min(1.6, over * 9) : 1
        p[i + 1] += y - gravity * high * rate * rate
        p[i + 2] += z
      }
      // Do not drift away from where the server keeps the body.
      this.lift += (1 - this.lift) * 0.015
      const ox = (p[0] + p[3]) / 2 - this.homeX,
        oz = (p[2] + p[5]) / 2 - this.homeZ,
        far = Math.hypot(ox, oz)
      if (far > 1.7)
        for (let i = 0; i < points * 3; i += 3) {
          p[i] -= (ox / far) * (far - 1.7) * 0.03
          p[i + 2] -= (oz / far) * (far - 1.7) * 0.03
        }
      if (this.loose & 1) this.spin()
      this.solve()
      let now = 0
      for (let i = 0; i < points * 3; i += 3) {
        fast = Math.max(
          fast,
          Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]),
        )
        if (i < 18) now = Math.min(now, p[i + 1] - q[i + 1])
      }
      if (drop < -1.6 * rate && now > drop * 0.5) this.knocks = Math.max(this.knocks, -drop / rate)
    }
    this.walls()
    if (fast / rate < 0.25 + Math.max(0, this.age - 0.8) * 0.4) this.still += dt
    else this.still = Math.max(0, this.still - dt)
    if ((this.still > 0.35 && this.age > 0.7) || this.age > 6) this.awake = false
  }
  // Where the server says the body lies.
  home(x: number, z: number) {
    this.homeX = x
    this.homeZ = z
  }
  // A head that came off rolls along the floor.
  private spin() {
    const n = J.head * 3,
      dx = this.p[n] - this.q[n],
      dz = this.p[n + 2] - this.q[n + 2],
      l = Math.hypot(dx, dz)
    if (l < 1e-6) return
    a.set(dz / l, 0, -dx / l)
    this.roll.premultiply(q1.setFromAxisAngle(a, l / (0.11 * this.k)))
  }
  private rx = 0
  private ry = 0
  private rz = 0
  private cs = 1
  private sn = 0
  private get(i: number, v: T.Vector3) {
    const x = this.p[i * 3] - this.rx,
      z = this.p[i * 3 + 2] - this.rz
    return v.set(x * this.cs - z * this.sn, (this.p[i * 3 + 1] - this.ry) / this.k, x * this.sn + z * this.cs)
  }
  // Turns the points into bones, in the space of a root at x, y, z that is turned by `yaw`.
  write(out: Limp, x: number, y: number, z: number, yaw: number) {
    const { pos, quat } = out
    this.rx = x
    this.ry = y
    this.rz = z
    this.cs = Math.cos(yaw) / this.k
    this.sn = Math.sin(yaw) / this.k
    // Pelvis
    this.get(J.hipL, a)
    this.get(J.hipR, b)
    this.get(J.spine, c)
    pos[B.hips].addVectors(a, b).multiplyScalar(0.5)
    ax.subVectors(b, a).normalize()
    ay.subVectors(c, pos[B.hips])
    ay.addScaledVector(ax, -ay.dot(ax)).normalize()
    az.crossVectors(ax, ay)
    basis(ax, ay, az, hipsQ)
    quat[B.hips].copy(hipsQ)
    for (const s of [0, 1]) {
      const T1 = s ? B.thighR : B.thighL,
        K = s ? J.knR : J.knL
      pos[T1].set((s ? 1 : -1) * body.hipX, 0, 0)
        .applyQuaternion(hipsQ)
        .add(pos[B.hips])
      this.get(K, pos[T1 + 1])
      this.get(K + 1, pos[T1 + 2])
      ahead.copy(az).negate()
      this.limb(out, T1, ahead, body.thigh, body.shin, -1)
      // Foot: the sole follows the toe point.
      this.get(K + 2, d)
      bz.subVectors(pos[T1 + 2], d).normalize()
      by.set(0, 1, 0).applyQuaternion(quat[T1 + 1])
      // The toe point hangs below the ankle, so lift the foot frame by that angle.
      bx.crossVectors(by, bz)
      if (bx.lengthSq() < 0.02) bx.set(1, 0, 0).applyQuaternion(quat[T1 + 1])
      bx.normalize()
      by.crossVectors(bz, bx).normalize()
      bx.crossVectors(by, bz)
      basis(bx, by, bz, quat[T1 + 2]).multiply(q1.setFromAxisAngle(X, 0.42))
    }
    // Chest
    this.get(J.shL, a)
    this.get(J.shR, b)
    d.addVectors(a, b).multiplyScalar(0.5)
    ax.subVectors(b, a).normalize()
    ay.subVectors(d, c)
    ay.addScaledVector(ax, -ay.dot(ax)).normalize()
    az.crossVectors(ax, ay)
    basis(ax, ay, az, chestQ).normalize()
    quat[B.chest].copy(chestQ)
    pos[B.waist]
      .set(0, body.waist - body.hip, 0)
      .applyQuaternion(hipsQ)
      .add(pos[B.hips])
    quat[B.waist].copy(hipsQ).slerp(chestQ, 0.5)
    pos[B.chest].copy(d).addScaledVector(ay, body.chest - body.shoulder)
    for (const s of [0, 1]) {
      const A = s ? B.armR : B.armL,
        E = s ? J.elR : J.elL,
        off = this.loose & (s ? 4 : 2)
      if (off) this.get(J.exL + s, pos[A])
      else
        pos[A].set((s ? 1 : -1) * body.shoulderX * this.wide, body.shoulder - body.chest, 0)
          .applyQuaternion(chestQ)
          .add(pos[B.chest])
      this.get(E, pos[A + 1])
      this.get(E + 1, pos[A + 2])
      // Elbows point away from the chest and to the back.
      ahead.copy(az).addScaledVector(ax, s ? 0.7 : -0.7)
      this.limb(out, A, ahead, body.upper, body.fore, 1)
      // A limp wrist.
      quat[A + 2].copy(quat[A + 1]).multiply(q1.setFromAxisAngle(X, 0.22))
    }
    // Exact limb lengths can push a hand or a foot a little into the floor. The whole body gives way.
    let deep = 0
    for (const [i, bone] of ends) deep = Math.max(deep, (this.ground[i] + 0.03 - y) / this.k - pos[bone].y)
    if (deep > 0) for (let i = 0; i <= B.footR; i++) pos[i].y += Math.min(deep, 0.14)
    // Head
    pos[B.head]
      .set(0, body.neck - body.chest, 0)
      .applyQuaternion(chestQ)
      .add(pos[B.chest])
    this.get(J.head, d)
    if (this.loose & 1) {
      q2.setFromAxisAngle(Y, -yaw).multiply(this.roll)
      quat[B.head].copy(q2)
      pos[B.head].set(0, -0.13, 0).applyQuaternion(q2).add(d)
    } else {
      bx.subVectors(d, pos[B.head]).normalize()
      q1.setFromUnitVectors(ay, bx)
      quat[B.head].copy(q1).multiply(chestQ)
    }
  }
  // Two bones between three known joints. Lengths are restored along the way, so the mesh never stretches.
  private limb(out: Limp, i: number, toward: T.Vector3, la: number, lb: number, flip: number) {
    const { pos, quat } = out,
      from = pos[i],
      mid = pos[i + 1],
      end = pos[i + 2]
    a.subVectors(end, from)
    const l = a.length() || 1e-6
    a.multiplyScalar(1 / l)
    b.subVectors(mid, from)
    pole.copy(b).addScaledVector(a, -b.dot(a))
    // Nearly straight limbs have no clear bend, so they borrow one.
    toward.addScaledVector(a, -toward.dot(a))
    if (toward.lengthSq() > 1e-6) pole.addScaledVector(toward.normalize(), 0.045)
    if (pole.lengthSq() < 1e-8) pole.set(a.y, -a.x, 0.01)
    pole.normalize()
    by.subVectors(from, mid).normalize()
    bx.crossVectors(pole, a).multiplyScalar(flip)
    bx.addScaledVector(by, -bx.dot(by)).normalize()
    bz.crossVectors(bx, by)
    basis(bx, by, bz, quat[i]).normalize()
    mid.copy(from).addScaledVector(by, -la)
    b.subVectors(mid, end).normalize()
    bx.addScaledVector(b, -bx.dot(b)).normalize()
    bz.crossVectors(bx, b)
    basis(bx, b, bz, quat[i + 1]).normalize()
    end.copy(mid).addScaledVector(b, -lb)
  }
}
const by = V(),
  bz = V(),
  X = new T.Vector3(1, 0, 0),
  Y = new T.Vector3(0, 1, 0)
// The same points, taken from bones in model space. `m` brings them to the world.
const from: [number, number, number, number, number][] = [
  [J.hipL, B.thighL, 0, 0, 0],
  [J.hipR, B.thighR, 0, 0, 0],
  [J.spine, B.waist, 0, spineY - body.waist, 0],
  [J.shL, B.armL, 0, 0, 0],
  [J.shR, B.armR, 0, 0, 0],
  [J.head, B.head, 0, 0.13, 0],
  [J.elL, B.foreL, 0, 0, 0],
  [J.haL, B.handL, 0, 0, 0],
  [J.elR, B.foreR, 0, 0, 0],
  [J.haR, B.handR, 0, 0, 0],
  [J.knL, B.shinL, 0, 0, 0],
  [J.anL, B.footL, 0, 0, 0],
  [J.toL, B.footL, 0, -0.07, -0.155],
  [J.knR, B.shinR, 0, 0, 0],
  [J.anR, B.footR, 0, 0, 0],
  [J.toR, B.footR, 0, -0.07, -0.155],
  [J.exL, B.armL, 0, 0, 0],
  [J.exR, B.armR, 0, 0, 0],
]
export function sample(c: Limp, x: number, y: number, z: number, yaw: number, k: number, out: Float64Array) {
  const cs = Math.cos(yaw) * k,
    sn = Math.sin(yaw) * k
  for (const [i, bone, ox, oy, oz] of from) {
    a.set(ox, oy, oz).applyQuaternion(c.quat[bone]).add(c.pos[bone])
    out[i * 3] = x + a.x * cs + a.z * sn
    out[i * 3 + 1] = y + a.y * k
    out[i * 3 + 2] = z - a.x * sn + a.z * cs
  }
}

const ends: [number, number][] = [
  [J.elL, B.foreL],
  [J.haL, B.handL],
  [J.elR, B.foreR],
  [J.haR, B.handR],
  [J.knL, B.shinL],
  [J.anL, B.footL],
  [J.knR, B.shinR],
  [J.anR, B.footR],
]

// ---- Pool ----
const pool = Array.from({ length: most }, () => ({ doll: new Ragdoll(), used: false }))
export function takeDoll() {
  const s = pool.find((o) => !o.used)
  if (!s) return
  s.used = true
  return s.doll
}
export function freeDoll(d: Ragdoll) {
  const s = pool.find((o) => o.doll === d)
  if (s) s.used = d.awake = false
}
export const limpBodies = () => pool.reduce((n, o) => n + (o.used ? 1 : 0), 0)
