import * as T from 'three'
import type { World } from '../common/stage'
import { label } from '../common/fx'
import { clamp, gap } from '../common/net'
import { kits, type Unit } from './map'
import { reloadProgress, vector, type Field } from './blocks'
import { specs, worldGun } from './guns'
import { paint, Sculpt } from './sculpt'
import { armor, solo } from './objectives'

const max = 12,
  boot = 0x10151c,
  strap = 0x64768d
const names = ['torso', 'pelvis', 'head', 'arm', 'fore', 'thigh', 'shin'] as const
type Bone = (typeof names)[number]
// Bones hang from their joint along -y and face -z.
function shapes(index: number) {
  const paint = armor[index],
    plate = paint.hex,
    cloth = new T.Color(plate).multiplyScalar(0.39).getHex()
  const make = (f: (s: Sculpt) => void) => {
    const s = new Sculpt({ rough: 0.75 })
    f(s)
    return s.build()
  }
  const lit = (glow: number, b = 0.004) => ({ team: true, glow: glow * 0.25, b })
  return {
    torso: make((s) => {
      s.box(cloth, 0, -0.17, 0, 0.36, 0.34, 0.22, { b: 0.06 })
      s.box(cloth, 0, -0.38, 0, 0.29, 0.2, 0.19, { b: 0.05 })
      s.box(plate, 0, -0.17, -0.105, 0.31, 0.29, 0.06, { b: 0.025, rough: 0.5 })
      s.box(plate, 0, -0.16, 0.13, 0.29, 0.33, 0.1, { b: 0.03, rough: 0.5 })
      s.box(0xffffff, 0, -0.095, -0.14, 0.2, 0.035, 0.012, lit(1.5))
      s.box(0xffffff, 0, -0.12, 0.186, 0.12, 0.042, 0.012, lit(1.1))
      // Segmented chest plate, reinforced collar and belt pouches.
      for (let i = 0; i < 3; i++) {
        s.box(plate, 0, -0.185 - i * 0.052, -0.139, 0.29 - i * 0.032, 0.047, 0.032, { b: 0.009, metal: 0.32 })
        s.box(boot, (i - 1) * 0.092, -0.38, -0.116, 0.078, 0.099, 0.065, { b: 0.01 })
        s.box(strap, (i - 1) * 0.092, -0.364, -0.153, 0.069, 0.018, 0.009, { b: 0.003 })
      }
      s.box(boot, 0, 0.002, 0.09, 0.33, 0.095, 0.115, { b: 0.022 })
      if (index === 1) s.box(cloth, 0, -0.24, 0.195, 0.265, 0.34, 0.13, { b: 0.048 })
      if (index === 3)
        for (const side of [-1, 1]) s.box(plate, 0.14 * side, -0.166, 0.155, 0.07, 0.29, 0.095, { b: 0.021 })
      for (const d of [-1, 1]) {
        s.box(plate, d * 0.225, -0.045, 0, 0.13, 0.1, 0.19, { b: 0.035, rz: d * -0.35, rough: 0.45 })
        s.box(0xffffff, d * 0.24, -0.005, 0, 0.09, 0.03, 0.15, { ...lit(0.9, 0.008), rz: d * -0.35 })
        s.box(strap, d * 0.1, -0.31, -0.135, 0.075, 0.1, 0.045, { b: 0.012 })
        s.box(plate, d * 0.228, -0.087, 0, 0.14, index === 3 ? 0.2 : 0.15, 0.22, {
          b: 0.035,
          rz: -0.28 * d,
          metal: 0.22,
        })
        s.box(boot, d * 0.23, -0.096, -0.106, 0.097, 0.045, 0.014, { b: 0.007 })
        s.box(0xffffff, d * 0.23, -0.092, -0.117, 0.071, 0.016, 0.008, lit(0.84))
      }
      s.limb(plate, [0, 0, 0], [0, 0.06, 0], 0.075, 0.06)
      s.limb(strap, [0.1, -0.02, 0.16], [0.1, 0.22, 0.17], 0.006, 0.004)
    }),
    pelvis: make((s) => {
      s.box(cloth, 0, -0.04, 0, 0.3, 0.2, 0.2, { b: 0.05 })
      s.box(boot, 0, 0.045, 0, 0.33, 0.055, 0.23, { b: 0.015 })
      for (const d of [-1, 1]) s.box(plate, d * 0.17, -0.01, 0.03, 0.06, 0.12, 0.12, { b: 0.015 })
    }),
    head: make((s) => {
      s.ball(0x1c232d, 0, 0.13, 0, 0.105, 0.125, 0.115)
      s.ball(plate, 0, 0.165, 0.008, 0.128, 0.115, 0.138, { rough: 0.35, metal: 0.2 })
      s.box(plate, 0, 0.06, -0.075, 0.15, 0.07, 0.09, { b: 0.025 })
      s.box(boot, 0, 0.144, -0.116, 0.224, 0.107, 0.065, { b: 0.033 })
      s.box(paint.visor, 0, 0.146, -0.14, index === 2 ? 0.206 : 0.191, index === 1 ? 0.047 : 0.069, 0.032, {
        metal: 0.68,
        rough: 0.18,
        b: 0.015,
        glow: 0.24,
      })
      s.box(plate, 0, 0.218, -0.092, 0.238, 0.042, index === 1 ? 0.169 : 0.114, { b: 0.015 })
      for (let i = -1; i <= 1; i++) s.box(boot, i * 0.033, 0.064, -0.127, 0.019, 0.032, 0.01, { b: 0.003 })
      if (index === 0) s.box(boot, 0.091, 0.202, -0.01, 0.099, 0.083, 0.142, { b: 0.016 })
      if (index === 2)
        for (const side of [-1, 1])
          s.box(0xdddfe0, side * 0.052, 0.258, -0.014, 0.032, 0.035, 0.136, { b: 0.014 })
      if (index === 3) s.box(boot, 0, 0.247, -0.045, 0.091, 0.048, 0.23, { b: 0.018 })
      for (const d of [-1, 1]) s.box(strap, d * 0.125, 0.125, 0.01, 0.035, 0.08, 0.075, { b: 0.012 })
    }),
    arm: make((s) => {
      s.limb(cloth, [0, 0.02, 0], [0, -0.28, 0], 0.07, 0.052)
      s.ball(cloth, 0, 0, 0, 0.074)
      s.limb(0xffffff, [0, -0.12, 0], [0, -0.155, 0], 0.066, 0.064, lit(1))
      s.ball(plate, 0, -0.28, 0.01, 0.058, 0.06, 0.06)
    }),
    fore: make((s) => {
      s.limb(cloth, [0, 0, 0], [0, -0.2, 0], 0.052, 0.04)
      s.box(plate, 0, -0.1, 0.03, 0.08, 0.15, 0.05, { b: 0.015 })
      s.box(boot, 0, -0.27, 0, 0.065, 0.1, 0.075, { b: 0.02 })
    }),
    thigh: make((s) => {
      s.limb(cloth, [0, 0.03, 0], [0, -0.42, 0], 0.098, 0.068)
      s.box(plate, 0, -0.2, -0.075, 0.11, 0.16, 0.04, { b: 0.015 })
      s.limb(0xffffff, [0, -0.33, 0], [0, -0.355, 0], 0.079, 0.078, lit(0.8))
      s.box(strap, 0, -0.42, -0.055, 0.105, 0.11, 0.05, { b: 0.02 })
    }),
    shin: make((s) => {
      s.limb(cloth, [0, 0.02, 0], [0, -0.32, 0], 0.07, 0.052)
      s.box(plate, 0, -0.19, -0.05, 0.095, 0.24, 0.045, { b: 0.016 })
      s.limb(boot, [0, -0.27, 0], [0, -0.42, 0], 0.062, 0.066)
      s.box(boot, 0, -0.415, -0.045, 0.105, 0.075, 0.27, { b: 0.025 })
    }),
  }
}
const joints = [
  'neck',
  'hip',
  'head',
  'shL',
  'elL',
  'haL',
  'shR',
  'elR',
  'haR',
  'hiL',
  'knL',
  'foL',
  'hiR',
  'knR',
  'foR',
] as const
type J = Record<(typeof joints)[number], T.Vector3>
const sticks: [keyof J, keyof J][] = [
  ['neck', 'hip'],
  ['neck', 'head'],
  ['neck', 'shL'],
  ['neck', 'shR'],
  ['shL', 'shR'],
  ['shL', 'elL'],
  ['elL', 'haL'],
  ['shR', 'elR'],
  ['elR', 'haR'],
  ['hip', 'hiL'],
  ['hip', 'hiR'],
  ['hiL', 'hiR'],
  ['hiL', 'knL'],
  ['knL', 'foL'],
  ['hiR', 'knR'],
  ['knR', 'foR'],
  ['shL', 'hiL'],
  ['shR', 'hiR'],
  ['shL', 'hiR'],
  ['head', 'shL'],
  ['head', 'shR'],
]
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const a1 = v(),
  a2 = v(),
  pole = v(),
  xAxis = v(),
  yAxis = v(),
  zAxis = v(),
  look = v(),
  grip = v(),
  chest = v(),
  hips = v(),
  m4 = new T.Matrix4()
// Two-bone reach. The middle joint bends toward the pole.
function reach(from: T.Vector3, to: T.Vector3, l1: number, l2: number, mid: T.Vector3) {
  a1.subVectors(to, from)
  const d = clamp(a1.length(), 0.08, l1 + l2 - 0.002)
  a1.normalize()
  to.copy(from).addScaledVector(a1, d)
  const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)
  a2.copy(pole).addScaledVector(a1, -pole.dot(a1)).normalize()
  mid
    .copy(from)
    .addScaledVector(a1, l1 * c)
    .addScaledVector(a2, l1 * Math.sqrt(1 - c * c))
}
function create(w: World, u: Unit, name: string) {
  const blank = () => Object.fromEntries(joints.map((k) => [k, v()])) as J,
    tag = label(name, { color: u.team ? '#ffd0b0' : '#c9f7ff', size: 0.34 })
  w.scene.add(tag)
  return {
    j: blank(),
    old: blank(),
    rest: [] as number[],
    tip: v(),
    dead: 0,
    phase: Math.random() * 6,
    hips: u.aim,
    crouch: 0,
    lean: 0,
    air: 0,
    hp: u.hp,
    flinch: 0,
    serial: u.serial,
    kick: 0,
    tag,
  }
}
type Actor = ReturnType<typeof create>
// Animated operators. One instanced mesh per bone draws the whole match.
export function squad(w: World, field: Field, colors: number[]) {
  const material = paint({ rim: 0.12 }),
    veil = new T.MeshBasicMaterial({ transparent: true, opacity: 0.34, depthTest: false, depthWrite: false }),
    geometry = armor.map((_, i) => shapes(i))
  const make = (g: T.BufferGeometry, n: number, m: T.Material) => {
    const mesh = new T.InstancedMesh(g, m, n)
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = m === material
    mesh.setColorAt(0, new T.Color(1, 1, 1))
    w.scene.add(mesh)
    return mesh
  }
  const set = (m: T.Material, skin: number) =>
    Object.fromEntries(names.map((b) => [b, make(geometry[skin][b], max * 2, m)])) as Record<
      Bone,
      T.InstancedMesh
    >
  const sets = armor.map((_, i) => set(material, i)),
    ghost = set(veil, 0),
    guns = kits.map((_, i) => make(worldGun(i), max, material)),
    all = [...sets.flatMap((s) => Object.values(s)), ...Object.values(ghost), ...guns]
  let solid = sets[0]
  for (const g of Object.values(ghost)) g.renderOrder = 40
  const actors = new Map<string, Actor>(),
    tint = new T.Color()
  let revealed = false
  function put(b: Bone, at: T.Vector3, toward: T.Vector3, face: T.Vector3, flip = 1) {
    yAxis.subVectors(at, toward).multiplyScalar(flip).normalize()
    zAxis.copy(face).addScaledVector(yAxis, -face.dot(yAxis)).normalize().negate()
    xAxis.crossVectors(yAxis, zAxis)
    m4.makeBasis(xAxis, yAxis, zAxis).setPosition(at)
    for (const mesh of revealed ? [solid[b], ghost[b]] : [solid[b]]) {
      mesh.setMatrixAt(mesh.count, m4)
      mesh.setColorAt(mesh.count++, tint)
    }
  }
  function draw(j: J, chest: T.Vector3, hips: T.Vector3, gaze: T.Vector3) {
    put('torso', j.neck, j.hip, chest)
    put('pelvis', j.hip, a1.copy(j.hip).lerp(j.neck, -1), hips)
    put('head', j.neck, j.head, gaze, -1)
    for (const s of ['L', 'R'] as const) {
      put('arm', j[`sh${s}`], j[`el${s}`], chest)
      put('fore', j[`el${s}`], j[`ha${s}`], chest)
      put('thigh', j[`hi${s}`], j[`kn${s}`], hips)
      put('shin', j[`kn${s}`], j[`fo${s}`], hips)
    }
  }
  // Verlet ragdoll that starts from the last animated pose.
  function fall(o: Actor, u: Unit, dt: number) {
    const { j, old } = o
    if (!o.dead) {
      o.rest = sticks.map(([a, b]) => j[a].distanceTo(j[b]))
      const f = u.fallen ?? { x: 0, z: 0, head: false }
      for (const k of joints) {
        const high = k === 'head' || k === 'neck' || k.startsWith('sh') ? 1 : 0.35,
          push = (f.head && k === 'head' ? 8 : 4.6) * high
        old[k].copy(j[k])
        old[k].x -= (u.vx * 0.4 + f.x * push + Math.random() - 0.5) / 60
        old[k].z -= (u.vz * 0.4 + f.z * push + Math.random() - 0.5) / 60
        old[k].y -= (1.4 + high * 1.2) / 60
      }
    }
    o.dead += dt
    const ground = Math.max(
      0,
      field.probe({ x: j.hip.x, y: j.hip.y + 0.4, z: j.hip.z }, vector(0, -1, 0), 30).end.y,
    )
    for (let left = Math.min(dt, 0.05); left > 0.001; left -= 1 / 60) {
      for (const k of joints) {
        a1.subVectors(j[k], old[k]).multiplyScalar(0.985)
        old[k].copy(j[k])
        j[k].add(a1)
        j[k].y -= 16 / 3600
      }
      for (let n = 0; n < 5; n++) {
        sticks.forEach(([a, b], i) => {
          a1.subVectors(j[b], j[a])
          const l = a1.length() || 1e-4,
            fix = (l - o.rest[i]) / l / 2
          j[a].addScaledVector(a1, fix)
          j[b].addScaledVector(a1, -fix)
        })
        for (const k of joints) {
          const floor = ground + (k === 'head' ? 0.12 : 0.08)
          if (j[k].y >= floor) continue
          j[k].y = floor
          old[k].x += (j[k].x - old[k].x) * 0.35
          old[k].z += (j[k].z - old[k].z) * 0.35
        }
      }
    }
    chest.crossVectors(yAxis.subVectors(j.neck, j.hip), xAxis.subVectors(j.shR, j.shL)).normalize()
    draw(j, chest, chest, chest)
  }
  function animate(o: Actor, u: Unit, dt: number, t: number) {
    const { j } = o,
      ease = 1 - Math.exp(-dt * 13),
      sx = Math.sin(u.aim),
      cz = -Math.cos(u.aim)
    // Hips follow the feet, the chest follows the weapon.
    const fwd = u.vx * sx + u.vz * cz,
      speed = Math.hypot(u.vx, u.vz),
      back = fwd < -0.8 ? -1 : 1,
      heading = speed > 0.6 ? Math.atan2(u.vx * back, -u.vz * back) : u.aim
    o.hips += gap(u.aim + clamp(gap(heading, u.aim), -0.95, 0.95), o.hips) * ease
    const sliding = u.slide > 0 ? 1 : 0
    o.crouch += (sliding - o.crouch) * ease
    o.air += ((u.grounded ? 0 : 1) - o.air) * ease
    o.lean += (clamp(fwd * 0.022, -0.12, 0.27) - o.lean) * ease
    o.phase += (speed * back * dt) / (0.42 + Math.min(speed, 13) * 0.05)
    const hx = Math.sin(o.hips),
      hz = -Math.cos(o.hips),
      run = Math.min(1, speed / 7) * (1 - o.air) * (1 - o.crouch)
    const hit = u.impact
    const force = hit ? o.flinch * hit.power : 0
    const pushX = -Math.sin(hit?.angle ?? 0) * force
    const pushZ = Math.cos(hit?.angle ?? 0) * force
    const height =
      0.93 - run * 0.05 - o.crouch * 0.6 + Math.abs(Math.sin(o.phase)) * 0.055 * run - force * 0.06
    const at = (out: T.Vector3, right: number, up: number, f: number) =>
      out.set(u.x - hz * right + hx * f, u.y + up, u.z + hx * right + hz * f)
    at(j.hip, 0, height, -o.crouch * 0.12)
    const lean = o.lean - o.crouch * 0.42,
      twist = Math.sin(o.phase) * 0.05 * run
    j.neck.copy(j.hip)
    j.neck.x += sx * Math.sin(lean) * 0.52 + pushX * 0.16
    j.neck.z += cz * Math.sin(lean) * 0.52 + pushZ * 0.16
    j.neck.y += 0.52 * Math.cos(lean) + Math.sin(t * 2.1 + u.x) * 0.008
    for (const s of ['L', 'R'] as const) {
      const d = s === 'L' ? -1 : 1
      j[`sh${s}`].set(
        j.neck.x - cz * d * 0.2 + sx * twist * d,
        j.neck.y - 0.055,
        j.neck.z + sx * d * 0.2 + cz * twist * d,
      )
      at(j[`hi${s}`], d * 0.095, height - 0.05, -o.crouch * 0.12)
      const ph = o.phase + (d > 0 ? Math.PI : 0),
        stride = Math.min(0.46, 0.12 + speed * 0.036) * run,
        step = 0.43 + Math.max(0, Math.cos(ph)) * (0.1 + 0.2 * Math.min(1, speed / 11)) * run
      // In the air the legs tuck and trail. In a slide the lead leg reaches forward.
      const lift = 0.6 + (d > 0 ? 0.12 : 0) - clamp(u.vy * 0.02, -0.2, 0.25),
        f = Math.sin(ph) * stride + (d > 0 ? 0.22 : -0.3) * o.air + (d > 0 ? 0.72 : 0.2) * o.crouch
      at(j[`fo${s}`], d * (0.1 + 0.03 * run), (step + (lift - step) * o.air) * (1 - o.crouch * 0.6), f)
      pole.set(hx, sliding * 0.5 + 0.05, hz)
      reach(j[`hi${s}`], j[`fo${s}`], 0.43, 0.43, j[`kn${s}`])
    }
    const up = clamp(u.up, -1.2, 1.2),
      reload = Math.sin(Math.PI * reloadProgress(u)),
      relaxed = speed > 10 && u.grounded && !sliding && o.kick < 0.05 ? 1 : 0,
      pitch = up - reload * 0.3 - relaxed * 0.45 + o.kick * 0.07
    look.set(sx * Math.cos(pitch), Math.sin(pitch), cz * Math.cos(pitch))
    grip.copy(j.shR).addScaledVector(look, 0.33 - o.kick * 0.06)
    grip.add(a1.set(cz * 0.13, -0.07 - relaxed * 0.08 + up * 0.05, -sx * 0.13))
    yAxis.set(0, 1, 0).addScaledVector(look, -look.y).normalize()
    zAxis.copy(look).negate()
    xAxis.crossVectors(yAxis, zAxis)
    m4.makeBasis(xAxis, yAxis, zAxis).setPosition(grip)
    o.tip.set(0, 0.02, specs[u.kit].muzzle).applyMatrix4(m4)
    j.haR.set(0.01, -0.09, 0.2).applyMatrix4(m4)
    j.haL.set(0, -0.06 - reload * 0.12, -0.32 + reload * 0.3).applyMatrix4(m4)
    pole.set(-cz * 0.7, -1, sx * 0.7)
    reach(j.shR, j.haR, 0.28, 0.28, j.elR)
    pole.set(cz * 0.7, -1, -sx * 0.7)
    reach(j.shL, j.haL, 0.28, 0.28, j.elL)
    // The free hand holds the cable and the body hangs from it.
    if (u.hook > 0) {
      a1.set(u.hx, u.hy, u.hz).sub(j.shL).normalize()
      j.haL.copy(j.shL).addScaledVector(a1, 0.55)
      pole.set(cz * 0.7, -1, -sx * 0.7)
      reach(j.shL, j.haL, 0.28, 0.28, j.elL)
    }
    j.head.set(j.neck.x + sx * 0.03, j.neck.y + 0.2, j.neck.z + cz * 0.03)
    if (hit?.head) {
      j.head.x += pushX * 0.1
      j.head.z += pushZ * 0.1
    }
    chest.set(sx, 0, cz)
    hips.set(hx, 0, hz)
  }
  return {
    muzzle: (id: string) => actors.get(id)?.tip,
    hand: (id: string) => actors.get(id)?.j.haL,
    update(dt: number, t: number, list: Unit[], me: Unit, nameOf: (id: string) => string, dark = 0) {
      material.userData.boost.value = 1 + dark * 9
      for (const m of all) m.count = 0
      for (const [id, o] of actors)
        if (!list.some((u) => u.id === id)) {
          o.tag.removeFromParent()
          o.tag.material.map?.dispose()
          o.tag.material.dispose()
          actors.delete(id)
        }
      for (const u of list.slice(0, max)) {
        solid = sets[u.skin] ?? sets[0]
        let o = actors.get(u.id)
        if (!o) actors.set(u.id, (o = create(w, u, nameOf(u.id))))
        const mine = u.id === me.id,
          friend = u.team === me.team
        o.tag.visible = friend && !mine && u.respawn <= 0
        revealed = !friend && u.marked > 0 && u.respawn <= 0
        if (u.hp < o.hp - 1) o.flinch = 1
        o.hp = u.hp
        o.flinch *= Math.exp(-dt * 9)
        tint
          .setHex(colors[solo(w.props.state.objective) ? (friend ? 0 : 1) : u.team])
          .multiplyScalar((1 + o.flinch * 2.5) * (u.protect > 0 ? 0.6 + 0.4 * Math.sin(t * 14) : 1))
        if (u.respawn > 0) {
          if (o.j.hip.lengthSq() > 0) fall(o, u, dt)
          continue
        }
        o.dead = 0
        if (u.serial !== o.serial) o.kick = 1
        o.serial = u.serial
        o.kick *= Math.exp(-dt * 16)
        animate(o, u, dt, t)
        o.tag.position.set(o.j.neck.x, o.j.neck.y + 0.72, o.j.neck.z)
        if (mine) continue
        const gun = guns[u.kit]
        gun.setMatrixAt(gun.count, m4)
        gun.setColorAt(gun.count++, tint)
        draw(o.j, chest, hips, look)
      }
      for (const m of all) {
        m.visible = m.count > 0
        if (!m.count) continue
        m.instanceMatrix.needsUpdate = true
        m.instanceColor!.needsUpdate = true
      }
    },
  }
}
