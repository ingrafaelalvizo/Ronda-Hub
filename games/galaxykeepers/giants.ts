// The colossal night walkers: a body on two planted feet, a searching light and the ground that answers.
import * as T from 'three'
import type { World } from '../common/stage'
import { clayMaterial, free, solid, type ClayMaterial, type Finish } from './clay'
import { giant } from './data'
import { joint, shape } from './models'
import { loft, sweep } from './sculpt'

const hide = 0x2a2d30,
  bone = 0x8d8a78,
  skin: Finish = { rough: 0.95 }
const H = giant.height
// Soft light in the air: a cone whose edges and far end fade out.
export function shaft(color: number, near: number, far: number, length: number, power = 1) {
  const g = new T.CylinderGeometry(near, far, length, 28, 1, true).translate(0, -length / 2, 0)
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { tone: { value: new T.Color(color) }, power: { value: power } },
      vertexShader:
        'varying vec3 n, w; varying float d; void main(){ n = normalMatrix * normal; d = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader:
        'varying vec3 n, w; varying float d; uniform vec3 tone; uniform float power; void main(){ float e = abs(dot(normalize(n), normalize(w))); gl_FragColor = vec4(tone * power * pow(e, 2.2) * pow(clamp(d, 0., 1.), 1.5) * smoothstep(.2, 2.5, -w.z), 1.); }',
    }),
  )
  m.renderOrder = 20
  return m as T.Mesh<T.CylinderGeometry, T.ShaderMaterial>
}
type Leg = { up: T.Group; low: T.Group; foot: T.Group }
type Walker = {
  root: T.Group
  skin: ClayMaterial
  torso: T.Group
  head: T.Group
  arms: { up: T.Group; low: T.Group }[]
  legs: Leg[]
  eye: T.Mesh
  beam: ReturnType<typeof shaft>
  at: number[]
  row: number[]
}
const thigh = 7.2,
  shin = 7.4,
  hipY = 13
function build(): Walker {
  const material = clayMaterial({
    detail: 0.9,
    haze: 0.52,
    rim: 0.09,
    rimColor: 0x7796be,
    coat: 0x222625,
    coatAmount: 0.58,
  })
  // Hashed coverage keeps the far leg from showing through the nearer one.
  material.alphaHash = true
  const root = new T.Group(),
    put = (to: T.Object3D, key: string, draw: Parameters<typeof shape>[1]) => {
      const m = solid(to, shape('giant/' + key, draw), material, false)
      m.frustumCulled = false
      return m
    }
  const wave = (a: number, y: number) => Math.sin(a * 7 + y * 1.3) * 0.09 + Math.sin(a * 3 - y * 2.1) * 0.1
  const paint = (a: number, y: number) => (Math.sin(a * 5 + y * 1.7) > 0.72 ? 0x3d4238 : hide)
  const torso = joint(root, 0, hipY, 0)
  put(torso, 'torso', (c) => {
    loft(
      c,
      [
        { y: -1.2, w: 1.5, d: 1.2 },
        { y: 0, w: 1.9, d: 1.5 },
        { y: 2.2, w: 1.45, d: 1.25, z: -0.2 },
        { y: 4.6, w: 2.3, d: 1.7, z: -0.8 },
        { y: 6.6, w: 2.7, d: 1.7, z: -1.5 },
        { y: 7.8, w: 1.4, d: 1.1, z: -2 },
      ],
      { color: paint, ...skin, seg: 34, sub: 5, bump: wave, round: [0.7, 0.7] },
    )
    // Exposed ribs, back spines and hanging moss.
    for (const s of [-1, 1])
      for (let i = 0; i < 5; i++)
        sweep(
          c,
          [
            [s * 0.2, 3 + i * 0.8, -1.8 - i * 0.22],
            [s * 1.9, 3.3 + i * 0.8, -1.7 - i * 0.2],
            [s * 2.5, 3.7 + i * 0.78, -0.4 - i * 0.2],
          ],
          [0.13, 0.17, 0.06],
          bone,
          { rough: 0.8 },
        )
    for (let i = 0; i < 8; i++)
      sweep(
        c,
        [
          [0, 0.4 + i, 1.2 - i * 0.2],
          [0, 1.3 + i * 1.02, 2.4 - i * 0.16],
        ],
        [0.42, 0.03],
        i % 2 ? 0x4b4a40 : 0x3a3a34,
        skin,
      )
    for (let i = 0; i < 18; i++) {
      const a = i * 0.7,
        y = 4 + (i % 5) * 0.75
      sweep(
        c,
        [
          [Math.sin(a) * 2, y, -0.9 + Math.cos(a) * 1.3],
          [Math.sin(a) * 2.2, y - 1.4, -0.9 + Math.cos(a) * 1.5],
          [Math.sin(a) * 2.1, y - 2.6 - (i % 3) * 0.7, -0.9 + Math.cos(a) * 1.5],
        ],
        [0.2, 0.16, 0.01],
        0x3c4a34,
        { ...skin, seg: 5 },
      )
    }
  })
  const head = joint(torso, 0, 8, -2.5)
  put(head, 'head', (c) => {
    sweep(
      c,
      [
        [0, -0.9, 1],
        [0, -0.1, 0.4],
        [0, 0.6, -0.2],
      ],
      [0.8, 0.62, 0.6],
      hide,
      skin,
    )
    // A skull like a deer without a jaw, one hollow for the light.
    loft(
      c,
      [
        { y: -1.4, w: 0.34, d: 0.3, z: 0.1 },
        { y: -0.6, w: 0.62, d: 0.5 },
        { y: 0.4, w: 1.05, d: 0.8, z: 0.1 },
        { y: 1.3, w: 0.95, d: 0.85, z: 0.3 },
        { y: 1.9, w: 0.45, d: 0.45, z: 0.4 },
      ],
      {
        color: bone,
        rough: 0.85,
        seg: 26,
        sub: 5,
        round: [0.8, 0.8],
        bump: (a, y) =>
          -0.5 * Math.exp(-(((y - 0.55) / 0.42) ** 2)) * Math.max(0, Math.cos(a)) ** 9 + wave(a, y * 3) * 0.3,
      },
      [0, 0.6, -0.5],
      [0.5, 0, 0],
    )
    // A split jaw and a dark socket around the pinprick of light.
    c.ball(0x09090c, 0, 0.93, -1.05, 1.46, 1.54, 0.62, skin)
    for (const s of [-1, 1]) {
      sweep(
        c,
        [
          [s * 0.84, 0.58, -0.66],
          [s * 0.54, -0.38, -1.1],
          [s * 0.21, -1.48, -1.75],
        ],
        [0.25, 0.16, 0.035],
        bone,
        skin,
      )
      for (let i = 0; i < 5; i++) {
        const y = 0.4 - i * 0.25
        sweep(
          c,
          [
            [s * (0.74 - i * 0.085), y, -0.86 - i * 0.13],
            [s * (0.55 - i * 0.065), y - 0.56, -1.16 - i * 0.15],
          ],
          [0.1, 0.008],
          0xb5aaa0,
          skin,
        )
      }
      sweep(
        c,
        [
          [s * 0.6, 1.6, 0],
          [s * 1.7, 2.8, 0.5],
          [s * 2.1, 4.3, 0],
          [s * 3.1, 5.3, -0.4],
        ],
        [0.3, 0.22, 0.15, 0.02],
        bone,
        { rough: 0.85 },
      )
      sweep(
        c,
        [
          [s * 1.8, 3.1, 0.4],
          [s * 2.8, 3.4, -0.3],
          [s * 3.4, 4.1, -0.7],
        ],
        [0.17, 0.12, 0.02],
        bone,
        { rough: 0.85 },
      )
      sweep(
        c,
        [
          [s * 2.05, 4.1, 0.1],
          [s * 1.4, 5.1, -0.3],
          [s * 1.5, 6, -0.4],
        ],
        [0.14, 0.1, 0.01],
        bone,
        { rough: 0.85 },
      )
    }
  })
  const eye = new T.Mesh(
    new T.IcosahedronGeometry(0.24, 2),
    new T.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true }),
  )
  eye.position.set(0, 0.95, -1.35)
  eye.scale.set(0.56, 1.48, 0.7)
  head.add(eye)
  const arms = [-1, 1].map((s) => {
    const up = joint(torso, s * 2.5, 6.6, -1.5)
    put(up, 'armUp' + s, (c) =>
      sweep(
        c,
        [
          [0, 0, 0],
          [s * 0.6, -2.8, 0.4],
          [s * 0.4, -6, 0],
        ],
        [0.95, 0.62, 0.5],
        (t) => (t % 0.3 > 0.2 ? 0x3d4238 : hide),
        { ...skin, seg: 12 },
      ),
    )
    const low = joint(up, s * 0.4, -6, 0)
    put(low, 'armLow' + s, (c) => {
      sweep(
        c,
        [
          [0, 0, 0],
          [0, -3, -0.5],
          [0, -5.8, -0.7],
        ],
        [0.52, 0.44, 0.36],
        hide,
        { ...skin, seg: 12 },
      )
      for (let i = 0; i < 4; i++)
        sweep(
          c,
          [
            [(i - 1.5) * 0.2, -5.6, -0.7],
            [(i - 1.5) * 0.42, -6.9, -1],
            [(i - 1.5) * 0.5, -8.3, -0.5],
          ],
          [0.22, 0.17, 0.02],
          hide,
          skin,
        )
      for (let i = 0; i < 5; i++)
        sweep(
          c,
          [
            [0, -1 - i, 0.2],
            [s * 0.3, -2 - i, 0.7],
            [s * 0.2, -3.1 - i, 0.7],
          ],
          [0.16, 0.12, 0.01],
          0x3c4a34,
          { ...skin, seg: 5 },
        )
    })
    return { up, low }
  })
  const legs = [-1, 1].map((s) => {
    const up = joint(root, s * 1.2, hipY, 0)
    put(up, 'legUp', (c) =>
      loft(
        c,
        [
          { y: -thigh, w: 0.72, d: 0.8 },
          { y: -thigh * 0.5, w: 0.95, d: 1.1 },
          { y: 0, w: 1.15, d: 1.25 },
        ],
        { color: paint, ...skin, seg: 22, sub: 6, round: [0.9, 0.8], bump: wave },
      ),
    )
    const low = joint(up, 0, -thigh, 0)
    put(low, 'legLow', (c) => {
      loft(
        c,
        [
          { y: -shin, w: 0.62, d: 0.66 },
          { y: -shin * 0.45, w: 0.72, d: 0.86, z: 0.12 },
          { y: 0, w: 0.74, d: 0.82 },
        ],
        { color: paint, ...skin, seg: 22, sub: 6, round: [0.6, 0.9], bump: wave },
      )
      sweep(
        c,
        [
          [0, 0.7, -0.7],
          [0, -0.2, -1.05],
          [0, -1.6, -0.7],
        ],
        [0.2, 0.42, 0.1],
        bone,
        { rough: 0.85 },
      )
    })
    const foot = joint(root, 0, 0, 0)
    put(foot, 'foot', (c) => {
      loft(
        c,
        [
          { y: 0, w: 1.5, d: 1.7, z: -0.3 },
          { y: 0.45, w: 1.4, d: 1.6, z: -0.25 },
          { y: 1.1, w: 0.85, d: 0.95 },
          { y: 1.7, w: 0.62, d: 0.66 },
        ],
        { color: paint, ...skin, seg: 22, sub: 5, round: [0.2, 0.6], bump: wave },
      )
      for (let i = 0; i < 4; i++)
        sweep(
          c,
          [
            [(i - 1.5) * 0.62, 0.6, -1.3],
            [(i - 1.5) * 0.85, 0.5, -2.2],
            [(i - 1.5) * 0.95, 0.02, -2.9],
          ],
          [0.42, 0.34, 0.05],
          i % 2 ? bone : 0x6a675a,
          { rough: 0.85 },
        )
    })
    return { up, low, foot }
  })
  const beam = shaft(0xffe2a0, 0.4, giant.gaze, 1, 0.2)
  beam.frustumCulled = false
  root.add(beam)
  return { root, skin: material, torso, head, arms, legs, eye, beam, at: [], row: [] }
}
const down = new T.Vector3(0, -1, 0)
// Solve shoulder and elbow in torso space so the fingers and server-side grip meet.
function closeHand(g: Walker, goal: T.Vector3, grip: number) {
  const arm = g.arms[1],
    elbow = arm.low.position.clone(),
    palm = new T.Vector3(0, -6.9, -1)
  const delta = g.torso.worldToLocal(goal.clone()).sub(arm.up.position)
  const a = elbow.length(),
    b = palm.length()
  const d = T.MathUtils.clamp(delta.length(), b - a + 0.01, a + b - 0.01)
  const h = (a * a + d * d - b * b) / (2 * d)
  const axis = delta.normalize(),
    sideways = new T.Vector3(1, -0.5, 0.2)
  const bend = sideways
    .addScaledVector(axis, -axis.dot(sideways))
    .setLength(Math.sqrt(Math.max(0, a * a - h * h)))
    .addScaledVector(axis, h)
  const upper = new T.Quaternion().setFromUnitVectors(elbow.normalize(), bend.clone().normalize())
  const end = axis.multiplyScalar(d).sub(bend).applyQuaternion(upper.clone().invert())
  const lower = new T.Quaternion().setFromUnitVectors(palm.normalize(), end.normalize())
  arm.up.quaternion.slerp(upper, grip)
  arm.low.quaternion.slerp(lower, grip)
}
export class Giants {
  root = new T.Group()
  private list = new Map<number, Walker>()
  private marks: { m: T.Mesh<T.CircleGeometry, T.ShaderMaterial>; t: number; life: number }[] = []
  near = 999 // distance to the closest one
  constructor(private w: World) {}
  eyeOf(id: number) {
    return this.list.get(id)?.eye.getWorldPosition(new T.Vector3())
  }
  sync(rows: number[][]) {
    const live = new Set(rows.map((r) => r[0]))
    for (const r of rows) {
      let g = this.list.get(r[0])
      if (!g) {
        g = build()
        this.root.add(g.root)
        this.list.set(r[0], g)
        g.at = r.slice(1)
      }
      g.row = r.slice(1)
      // Replant both feet while invisible. Never interpolate through the player.
      if (!g.row[14] && Math.hypot(g.row[0] - g.at[0], g.row[1] - g.at[1]) > 1) g.at = g.row.slice()
    }
    for (const [id, g] of this.list)
      if (!live.has(id)) {
        free(g.root)
        this.list.delete(id)
      }
  }
  // Rows hold body, both feet, gaze, attention and gait. The shadow of the next step comes with `foot` events.
  warn(x: number, y: number, z: number, r: number, life: number) {
    const m = new T.Mesh(
      new T.CircleGeometry(r * 1.5, 40).rotateX(-Math.PI / 2),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        uniforms: { u: { value: 0 } },
        vertexShader:
          'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'varying vec2 v; uniform float u; void main(){ float d = length(v) * 1.5; float disc = 1. - smoothstep(.25 + .75 * u, .5 + .75 * u, d); float ring = smoothstep(.07, 0., abs(d - 1.02)); gl_FragColor = vec4(mix(vec3(0.), vec3(1., .3, .16), ring), max(disc * .72 * u, ring * (.25 + .6 * u))); }',
      }),
    )
    m.position.set(x, y + 0.12, z)
    this.w.scene.add(m)
    this.marks.push({ m, t: 0, life })
  }
  // The searching light of the closest giant, for a real spot light.
  lamp?: { from: T.Vector3; to: T.Vector3; hunt: boolean; seen: number }
  update(
    dt: number,
    t: number,
    show: boolean,
    height: (x: number, z: number) => number,
    night: number,
    lift: number,
    gripper?: number,
  ) {
    this.root.visible = show
    this.near = 999
    this.lamp = undefined
    this.marks = this.marks.filter((q) => {
      q.t += dt
      q.m.material.uniforms.u.value = Math.min(1, q.t / q.life)
      q.m.visible = show
      if (q.t < q.life + 0.12) return true
      free(q.m)
      return false
    })
    if (!show) return
    const cam = this.w.camera.position,
      k = 1 - Math.exp(-dt * 13)
    for (const [id, g] of this.list) {
      // Keep the palm from clipping the captive’s first-person camera.
      g.arms[1].low.visible = gripper !== id
      const a = g.at
      g.row.forEach((v, i) => {
        const d = i === 2 ? Math.atan2(Math.sin(v - a[i]), Math.cos(v - a[i])) : v - a[i]
        a[i] += Math.abs(d) > 30 && i !== 2 ? d : d * (i === 15 && v === 0 ? 1 - Math.exp(-dt * 2.5) : k)
      })
      const [x, z, yaw, ax, ay, az, bx, by, bz, gx, gz, spot] = a,
        opacity = a[14],
        stare = Math.min(1, a[15]),
        grip = a[16] ?? 0,
        lean = Math.max(0, a[15] - 1, a[17] ?? 0),
        hunt = g.row[11] > 1.5,
        leg = g.row[12],
        u = a[13],
        base = lift + Math.min(height(ax, az), height(bx, bz)),
        sway = (leg ? -1 : 1) * Math.sin(u * Math.PI) * 0.055,
        bob = Math.sin(u * Math.PI) * 0.5
      const s = Math.sin(yaw),
        c = Math.cos(yaw)
      g.skin.opacity = opacity
      ;(g.eye.material as T.MeshBasicMaterial).opacity = opacity
      g.root.visible = opacity > 0.005
      const crouch = Math.max(3.5, Math.min(6.4, 4.3 + lift + height(gx, gz) - base))
      const hip = new T.Vector3(x, base + T.MathUtils.lerp(hipY + bob - 0.9, crouch, lean), z)
      g.torso.position.copy(hip)
      g.torso.rotation.set(
        -0.12 - (hunt ? 0.14 : 0) - stare * 0.16 - lean * 1.27,
        yaw + (leg ? 1 : -1) * Math.sin(u * Math.PI) * 0.08,
        sway * 1.2,
        'YXZ',
      )
      g.legs.forEach((l, i) => {
        const side = i ? 1 : -1,
          fx = i ? bx : ax,
          fz = i ? bz : az,
          fy = lift + height(fx, fz) + (i ? by : ay)
        l.up.position.set(hip.x + c * side * 1.25, hip.y - 0.2, hip.z - s * side * 1.25)
        const ankle = new T.Vector3(fx, fy + 1.3, fz),
          to = ankle.clone().sub(l.up.position),
          d = Math.min(thigh + shin - 0.05, to.length()),
          bend = Math.acos(
            Math.max(-1, Math.min(1, (thigh * thigh + d * d - shin * shin) / (2 * thigh * d))),
          ),
          knee =
            Math.PI -
            Math.acos(Math.max(-1, Math.min(1, (thigh * thigh + shin * shin - d * d) / (2 * thigh * shin))))
        // Knees point forward.
        const q = new T.Quaternion().setFromUnitVectors(down, to.normalize()),
          turn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw)
        l.up.quaternion
          .copy(q)
          .multiply(turn)
          .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), bend))
        l.low.rotation.x = -knee
        l.foot.position.set(fx, fy, fz)
        l.foot.rotation.set((i ? by : ay) * -0.06, yaw, 0, 'YXZ')
      })
      g.arms.forEach((l, i) => {
        if (grip > 0 && i === 1) {
          l.up.rotation.set(0.55 + lean * 1.68, 0, 0)
          l.low.rotation.set(0.6, 0, 0)
        }
        const f = (i === leg ? 1 : -1) * Math.sin(u * Math.PI)
        l.up.rotation.x += ((hunt ? 0.55 : 0.12) + lean * 1.68 + f * 0.22 - l.up.rotation.x) * k * 0.4
        l.up.rotation.z = (i ? 1 : -1) * (0.06 + Math.sin(t * 0.5 + i) * 0.03)
        l.low.rotation.x += ((hunt ? 0.6 : 0.2) - l.low.rotation.x) * k * 0.4
      })
      // The head and its light follow the gaze.
      g.torso.updateMatrixWorld()
      const eyeLine = lift + height(gx, gz) + stare * 1.5
      if (grip > 0.005) closeHand(g, new T.Vector3(gx, lift + a[18], gz), grip)
      const goal = new T.Vector3(gx, T.MathUtils.lerp(eyeLine, lift + (a[18] ?? 0) + 0.65, grip), gz),
        eye = g.head.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.8, 0)),
        dir = goal.clone().sub(eye),
        yawTo = Math.atan2(-dir.x, -dir.z) - g.torso.rotation.y
      g.head.rotation.y +=
        (Math.max(-1.2, Math.min(1.2, Math.atan2(Math.sin(yawTo), Math.cos(yawTo)))) - g.head.rotation.y) *
        k *
        0.6
      g.head.rotation.x +=
        (Math.atan2(dir.y, Math.hypot(dir.x, dir.z)) * 0.85 - g.torso.rotation.x - g.head.rotation.x) *
        k *
        0.6
      g.head.rotation.z = stare * (0.29 + 0.07 * Math.sin(t * 1.4))
      const tone = new T.Color(0xd5f7ff).lerp(new T.Color(0xff3a22), hunt ? 1 : Math.min(1, spot)),
        glare = hunt ? 1.35 : 1,
        from = g.eye.getWorldPosition(new T.Vector3())
      ;(g.eye.material as T.MeshBasicMaterial).color
        .copy(tone)
        .multiplyScalar((1.2 + Math.sin(t * 2) * 0.2) * 2.4 * glare * opacity ** 2)
      g.beam.visible = night > 0.35 && grip < 0.01 && g.row[15] === 0 && opacity > 0.99
      g.beam.position.copy(from)
      const long = from.distanceTo(goal)
      g.beam.quaternion.setFromUnitVectors(down, goal.clone().sub(from).normalize())
      g.beam.scale.set(1, long, 1)
      g.beam.material.uniforms.tone.value.copy(tone)
      g.beam.material.uniforms.power.value = (hunt ? 0.15 : 0.055) * glare * night
      const far = Math.hypot(x - cam.x, z - cam.z)
      if (far < this.near) {
        this.near = far
        this.lamp = g.beam.visible ? { from, to: goal, hunt, seen: spot } : undefined
      }
    }
  }
  close() {
    for (const g of this.list.values()) free(g.root)
    for (const q of this.marks) free(q.m)
  }
}
