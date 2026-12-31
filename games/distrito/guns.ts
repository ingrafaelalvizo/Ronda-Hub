import * as T from 'three'
import { armor } from './objectives'
import type { World } from '../common/stage'
import { kits, type Unit } from './map'
import { insertPhase, reloadProgress } from './blocks'
import { ease, paint, Sculpt, Spring, type P3 } from './sculpt'

const black = 0x12171f,
  steel = 0x5d6b7c,
  iron = 0x2a3442,
  pale = 0xb9c4cf,
  accents = [0xe8743a, 0xc9852f, 0x7f9bb0, 0xd8c23a]
const dark = { rough: 0.62, metal: 0.25 },
  shiny = { rough: 0.32, metal: 0.85 },
  poly = { rough: 0.7, metal: 0.05 }
// Muzzle z, sight height, distance while aiming, support hand and ejection port.
export const specs: { muzzle: number; sight: number; near: number; hold: P3; port: P3 }[] = [
  { muzzle: -0.84, sight: 0.172, near: -0.36, hold: [0, -0.035, -0.36], port: [0.05, 0.03, -0.02] },
  { muzzle: -0.86, sight: 0.105, near: -0.34, hold: [0, -0.055, -0.43], port: [0.05, 0.02, 0] },
  { muzzle: -1.12, sight: 0.172, near: -0.3, hold: [0, -0.04, -0.42], port: [0.05, 0.03, 0.02] },
  { muzzle: -0.62, sight: 0.154, near: -0.36, hold: [0, -0.05, -0.33], port: [0.045, 0.03, -0.06] },
]
function rail(s: Sculpt, from: number, to: number, y: number) {
  s.box(black, 0, y, (from + to) / 2, 0.036, 0.012, from - to, dark)
  for (let z = to + 0.012; z < from; z += 0.024)
    s.box(iron, 0, y + 0.01, z, 0.04, 0.01, 0.012, { ...dark, b: 0.002 })
}
function grip(s: Sculpt, z = 0.17) {
  s.plate(
    black,
    [
      [z - 0.03, -0.04],
      [z + 0.035, -0.04],
      [z + 0.075, -0.2],
      [z + 0.005, -0.215],
    ],
    0.046,
    poly,
  )
  for (let i = 0; i < 4; i++)
    s.box(iron, 0, -0.085 - i * 0.027, z + 0.018 + i * 0.008, 0.05, 0.009, 0.05, poly)
  s.ring(black, 0, -0.068, z - 0.062, 0.035, 0.006, { ...dark, ry: Math.PI / 2 })
  s.box(steel, 0, -0.06, z - 0.055, 0.01, 0.034, 0.01, { ...shiny, rx: 0.25 })
}
function dotSight(s: Sculpt, z: number, y: number) {
  s.box(black, 0, y - 0.052, z, 0.052, 0.02, 0.085, dark)
  for (const d of [-1, 1]) s.box(iron, d * 0.036, y - 0.004, z, 0.008, 0.082, 0.05, dark)
  s.box(iron, 0, y + 0.038, z, 0.08, 0.009, 0.056, dark)
}
// Each weapon has a static body, a magazine and one moving part.
const makers: ((body: Sculpt, mag: Sculpt, slide: Sculpt) => void)[] = [
  (s, m, b) => {
    const c = accents[0],
      shell = { rough: 0.42, metal: 0.3 }
    s.plate(
      iron,
      [
        [0.13, -0.045],
        [0.13, 0.055],
        [-0.2, 0.058],
        [-0.22, -0.02],
        [-0.06, -0.05],
      ],
      0.062,
      dark,
    )
    s.plate(
      c,
      [
        [0.1, 0.01],
        [0.1, 0.045],
        [-0.17, 0.048],
        [-0.19, 0.01],
        [-0.12, -0.004],
      ],
      0.07,
      shell,
    )
    s.plate(
      c,
      [
        [-0.21, -0.035],
        [-0.21, 0.052],
        [-0.55, 0.046],
        [-0.58, 0.02],
        [-0.55, -0.028],
      ],
      0.064,
      shell,
    )
    for (let i = 0; i < 5; i++)
      for (const d of [-1, 1]) s.box(black, d * 0.032, 0.012, -0.26 - i * 0.058, 0.006, 0.022, 0.034, dark)
    rail(s, 0.11, -0.54, 0.064)
    s.limb(steel, [0, 0.012, -0.55], [0, 0.012, -0.74], 0.013, 0.013, shiny)
    s.limb(black, [0, 0.012, -0.73], [0, 0.012, -0.84], 0.024, 0.02, dark)
    for (let i = 0; i < 3; i++) s.box(pale, 0, 0.012, -0.752 - i * 0.027, 0.05, 0.009, 0.01, shiny)
    s.plate(
      black,
      [
        [0.13, 0.045],
        [0.2, 0.04],
        [0.44, 0.052],
        [0.46, -0.09],
        [0.42, -0.1],
        [0.34, -0.03],
        [0.13, -0.02],
      ],
      0.044,
      poly,
    )
    s.box(c, 0, -0.02, 0.462, 0.05, 0.13, 0.014, poly)
    s.plate(
      iron,
      [
        [-0.02, -0.04],
        [0.06, -0.04],
        [0.05, -0.085],
        [-0.03, -0.085],
      ],
      0.056,
      dark,
    )
    grip(s)
    dotSight(s, -0.02, 0.17)
    m.plate(
      black,
      [
        [-0.018, -0.05],
        [0.046, -0.05],
        [0.02, -0.2],
        [-0.035, -0.245],
        [-0.09, -0.225],
        [-0.042, -0.14],
      ],
      0.036,
      poly,
    )
    m.box(c, 0, -0.235, -0.058, 0.043, 0.014, 0.062, { ...poly, rx: -0.35 })
    b.box(steel, 0.036, 0.034, -0.02, 0.008, 0.022, 0.08, shiny)
    b.box(black, -0.045, 0.045, 0.03, 0.03, 0.014, 0.02, dark)
  },
  (s, m, b) => {
    const c = accents[1]
    s.plate(
      iron,
      [
        [0.16, -0.05],
        [0.17, 0.04],
        [0.1, 0.066],
        [-0.2, 0.066],
        [-0.22, -0.05],
      ],
      0.07,
      { rough: 0.4, metal: 0.55 },
    )
    s.plate(
      c,
      [
        [0.14, -0.01],
        [0.13, 0.025],
        [-0.18, 0.03],
        [-0.18, -0.02],
      ],
      0.077,
      { rough: 0.35, metal: 0.7 },
    )
    s.limb(steel, [0, 0.038, -0.2], [0, 0.038, -0.86], 0.026, 0.026, shiny)
    s.limb(iron, [0, 0.038, -0.6], [0, 0.038, -0.76], 0.034, 0.034, dark)
    s.limb(iron, [0, -0.022, -0.2], [0, -0.022, -0.74], 0.021, 0.021, { rough: 0.4, metal: 0.7 })
    s.box(iron, 0, 0.008, -0.72, 0.05, 0.09, 0.03, dark)
    for (let i = 0; i < 7; i++) s.box(black, 0, 0.068, -0.3 - i * 0.05, 0.03, 0.012, 0.026, dark)
    s.box(0xff9a3a, 0, 0.09, -0.82, 0.011, 0.024, 0.014, { glow: 1.4 })
    s.box(black, 0, 0.082, 0.08, 0.05, 0.03, 0.03, dark)
    for (const d of [-1, 1]) s.box(0xff9a3a, d * 0.017, 0.098, 0.096, 0.006, 0.008, 0.003, { glow: 1.4 })
    s.plate(
      0x6b3f24,
      [
        [0.15, 0.03],
        [0.46, -0.01],
        [0.48, -0.15],
        [0.44, -0.16],
        [0.28, -0.075],
        [0.15, -0.045],
      ],
      0.052,
      { rough: 0.45 },
    )
    s.box(black, 0, -0.08, 0.476, 0.056, 0.15, 0.02, poly)
    for (let i = 0; i < 4; i++) {
      const z = -0.13 + i * 0.045
      s.limb(0xd63b2b, [-0.052, -0.015, z], [-0.052, 0.045, z], 0.0165)
      s.limb(0xd9b25a, [-0.052, -0.035, z], [-0.052, -0.013, z], 0.0172, 0.0172, shiny)
    }
    grip(s)
    m.limb(0xd63b2b, [0, -0.09, -0.03], [0, -0.09, -0.08], 0.0165)
    m.limb(0xd9b25a, [0, -0.09, -0.01], [0, -0.09, -0.032], 0.0172, 0.0172, shiny)
    b.plate(
      0x6b3f24,
      [
        [-0.3, -0.055],
        [-0.3, 0],
        [-0.54, 0],
        [-0.55, -0.02],
        [-0.54, -0.062],
      ],
      0.07,
      { rough: 0.5 },
    )
    for (let i = 0; i < 7; i++)
      b.box(0x3f2415, 0, -0.03, -0.32 - i * 0.032, 0.076, 0.05, 0.01, { rough: 0.6 })
  },
  (s, m, b) => {
    const c = accents[2],
      tube = { rough: 0.45, metal: 0.4 }
    s.plate(
      c,
      [
        [0.14, -0.045],
        [0.14, 0.05],
        [-0.24, 0.054],
        [-0.27, -0.02],
        [-0.08, -0.052],
      ],
      0.066,
      tube,
    )
    s.plate(
      iron,
      [
        [-0.24, -0.035],
        [-0.24, 0.05],
        [-0.62, 0.044],
        [-0.66, 0],
        [-0.62, -0.03],
      ],
      0.058,
      dark,
    )
    for (let i = 0; i < 6; i++)
      s.box(black, 0, 0.01, -0.3 - i * 0.055, 0.063, 0.014, 0.036, { ...dark, rx: 0.5 })
    rail(s, 0.1, -0.3, 0.06)
    s.limb(steel, [0, 0.012, -0.62], [0, 0.012, -1], 0.015, 0.013, shiny)
    s.limb(black, [0, 0.012, -0.98], [0, 0.012, -1.12], 0.027, 0.027, dark)
    s.plate(
      c,
      [
        [0.14, 0.03],
        [0.22, 0.02],
        [0.3, 0.055],
        [0.46, 0.055],
        [0.48, -0.13],
        [0.44, -0.14],
        [0.37, -0.06],
        [0.24, -0.04],
        [0.14, -0.04],
      ],
      0.05,
      tube,
    )
    s.box(black, 0, -0.035, 0.478, 0.056, 0.17, 0.02, poly)
    s.limb(black, [0, 0.172, 0.1], [0, 0.172, -0.2], 0.03, 0.03, tube)
    s.limb(black, [0, 0.172, -0.18], [0, 0.172, -0.3], 0.034, 0.046, tube)
    s.limb(black, [0, 0.172, 0.08], [0, 0.172, 0.15], 0.034, 0.041, tube)
    s.limb(0x3bb6ff, [0, 0.172, 0.146], [0, 0.172, 0.152], 0.036, 0.036, {
      rough: 0.05,
      metal: 0.8,
      glow: 0.2,
    })
    s.limb(steel, [0, 0.19, -0.05], [0, 0.22, -0.05], 0.018, 0.018, shiny)
    s.limb(steel, [0.02, 0.172, -0.05], [0.05, 0.172, -0.05], 0.017, 0.017, shiny)
    for (const z of [0.04, -0.15]) s.box(iron, 0, 0.115, z, 0.036, 0.075, 0.026, dark)
    grip(s)
    m.plate(
      black,
      [
        [-0.05, -0.05],
        [0.05, -0.05],
        [0.045, -0.155],
        [-0.055, -0.165],
      ],
      0.042,
      poly,
    )
    b.limb(steel, [0.03, 0.022, 0.06], [0.085, 0.012, 0.075], 0.007, 0.007, shiny)
    b.ball(black, 0.09, 0.01, 0.077, 0.014)
  },
  (s, m, b) => {
    const c = accents[3]
    s.plate(
      iron,
      [
        [0.12, -0.04],
        [0.13, 0.05],
        [-0.36, 0.055],
        [-0.42, 0.03],
        [-0.4, -0.035],
        [-0.2, -0.05],
      ],
      0.066,
      dark,
    )
    s.plate(
      c,
      [
        [0.1, 0.012],
        [0.09, 0.045],
        [-0.34, 0.048],
        [-0.38, 0.03],
        [-0.3, 0.008],
      ],
      0.073,
      { rough: 0.38, metal: 0.15 },
    )
    s.limb(black, [0, 0.01, -0.38], [0, 0.01, -0.62], 0.029, 0.029, { rough: 0.5, metal: 0.4 })
    for (let i = 0; i < 5; i++) s.ring(iron, 0, 0.01, -0.42 - i * 0.04, 0.029, 0.004, dark)
    rail(s, 0.09, -0.3, 0.06)
    s.box(steel, 0, 0.02, 0.2, 0.014, 0.014, 0.2, shiny)
    s.box(steel, 0, -0.045, 0.2, 0.014, 0.014, 0.2, shiny)
    s.box(black, 0, -0.012, 0.31, 0.044, 0.12, 0.026, poly)
    grip(s, 0.13)
    dotSight(s, -0.05, 0.152)
    m.plate(
      black,
      [
        [-0.02, -0.045],
        [0.032, -0.045],
        [0.026, -0.285],
        [-0.03, -0.295],
      ],
      0.032,
      poly,
    )
    m.box(c, 0, -0.29, -0.002, 0.038, 0.014, 0.062, poly)
    b.box(pale, 0.036, 0.03, -0.06, 0.008, 0.02, 0.07, shiny)
    b.box(c, -0.043, 0.04, -0.14, 0.024, 0.014, 0.018, dark)
  },
]
// Complete weapon in one geometry, for other players.
export function worldGun(i: number) {
  const s = new Sculpt()
  makers[i](s, s, s)
  return s.build()
}
function glove(d: number) {
  const s = new Sculpt(),
    skin = 0x2b3746,
    pad = 0x151b24
  // Palm under the weapon, thumb on the near side, fingers wrapped over the far side.
  s.box(skin, 0, -0.03, 0, 0.082, 0.045, 0.105, { ...poly, b: 0.016 })
  for (let k = 0; k < 4; k++) {
    const z = 0.036 - k * 0.025
    s.limb(skin, [d * 0.034, -0.032, z], [d * 0.053, 0.002, z - 0.003], 0.0135, 0.0125, poly)
    s.ball(pad, d * 0.053, 0.002, z - 0.003, 0.0135)
    s.limb(skin, [d * 0.053, 0.002, z - 0.003], [d * 0.034, 0.026, z - 0.004], 0.0125, 0.0105, poly)
  }
  s.limb(skin, [-d * 0.038, -0.03, 0.03], [-d * 0.055, 0.002, -0.004], 0.0165, 0.0145, poly)
  s.ball(pad, -d * 0.055, 0.002, -0.004, 0.0155)
  s.limb(skin, [-d * 0.055, 0.002, -0.004], [-d * 0.045, 0.016, -0.05], 0.014, 0.011, poly)
  const wrist = [-d * 0.012, -0.045, 0.055],
    elbow = [-d * 0.17, -0.27, 0.56]
  const on = (f: number) => wrist.map((v, i) => v + (elbow[i] - v) * f) as P3
  s.limb(pad, on(-0.02), on(0.14), 0.036, 0.043, poly)
  s.limb(0xffffff, on(0.13), on(0.165), 0.0455, 0.047, { team: true, glow: 0.7 })
  s.limb(0xffffff, on(0.15), on(1), 0.043, 0.078, { rough: 0.85, team: true })
  for (const f of [0.3, 0.42, 0.56, 0.7])
    s.limb(0x2f3c4e, on(f), on(f + 0.035), 0.055 + f * 0.024, 0.056 + f * 0.026, { rough: 0.9 })
  return s.build()
}
// First-person weapons with hands, scaled down near the lens so they never enter a wall.
export function armory(w: World, team: number) {
  const material = paint({ team }),
    sleeves = paint({ team: armor[0].hex }),
    hands = [glove(1), glove(-1)]
  const glowing = (color: number, power: number) =>
    new T.MeshBasicMaterial({
      color: new T.Color(color).multiplyScalar(power),
      transparent: true,
      depthWrite: false,
    })
  const fire = glowing(0xffb04a, 5),
    core = glowing(0xfff0c8, 7),
    petal = new T.OctahedronGeometry(1),
    reticle = glowing(0xff4a2e, 3)
  reticle.depthTest = false
  const rigs = makers.map((make, i) => {
    const parts = [new Sculpt(), new Sculpt(), new Sculpt()]
    make(parts[0], parts[1], parts[2])
    const root = w.group(w.camera)
    const mesh = (g: T.BufferGeometry, p: T.Object3D = root) => {
      const m = new T.Mesh(g, material)
      p.add(m)
      return m
    }
    const [, mag, slide] = parts.map((s) => mesh(s.build()))
    const spent = mesh(mag.geometry)
    spent.visible = false
    const left = w.group(root),
      right = w.group(root),
      flash = w.group(root, 0, 0.012, specs[i].muzzle - 0.03)
    mesh(hands[0], left).material = sleeves
    mesh(hands[1], right).material = sleeves
    for (let k = 0; k < 6; k++) {
      const p = new T.Mesh(petal, k ? fire : core),
        a = (k / 5) * Math.PI * 2
      if (k) {
        p.scale.set(0.022, 0.11, 0.02)
        p.position.set(-Math.sin(a) * 0.08, Math.cos(a) * 0.08, 0)
        p.rotation.z = a
      } else {
        p.scale.set(0.035, 0.035, 0.15)
        p.position.z = -0.08
      }
      flash.add(p)
    }
    if (i === 0 || i === 3)
      for (const g of [new T.CircleGeometry(0.0022, 14), new T.RingGeometry(0.0125, 0.0138, 32)]) {
        const m = new T.Mesh(g, reticle)
        m.position.set(0, specs[i].sight, i ? -0.05 : -0.02)
        m.renderOrder = 60
        root.add(m)
      }
    root.scale.setScalar(0.2)
    root.traverse((n) => {
      n.layers.set(1)
      n.frustumCulled = false
    })
    root.visible = false
    return { root, mag, spent, slide, left, right, flash }
  })
  const back = new Spring(420, 24),
    climb = new Spring(300, 19),
    yaw = new Spring(260, 18),
    swayX = new Spring(120, 15),
    swayY = new Spring(120, 15),
    drop = new Spring(150, 13)
  let shown = -1,
    raise = 1,
    ads = 0,
    run = 0,
    tilt = 0,
    pace = 0,
    shot = 9,
    inspect = 0,
    toss = 0,
    stage = 0
  const mix = T.MathUtils.lerp,
    tip = new T.Vector3()
  return {
    get aim() {
      return ads
    },
    fire(kit: number, quiet: boolean, side: number) {
      shot = 0
      inspect = 0
      const k = kits[kit].kick * (quiet ? 0.3 : 1) * (1 - ads * 0.45)
      back.v += 2.3 * k
      climb.v += 2.6 * k
      yaw.v -= side * 260 * k
    },
    inspect: () => (inspect = inspect ? 0 : 0.001),
    toss: () => (toss = 1),
    land: (force: number) => (drop.v -= force),
    at(kit: number, port = false) {
      const { root } = rigs[kit]
      root.updateWorldMatrix(true, false)
      if (port) tip.set(...specs[kit].port)
      else tip.set(0, 0.012, specs[kit].muzzle)
      return tip.applyMatrix4(root.matrixWorld)
    },
    // Returns the sounds that the reload reached in this frame.
    update(dt: number, t: number, u: Unit, turnX: number, turnY: number, sprint: boolean, quiet: boolean) {
      sleeves.userData.team.setHex((armor[u.skin] ?? armor[0]).hex)
      if (shown !== u.kit) {
        shown = u.kit
        raise = 1
        stage = 0
        inspect = 0
      }
      const spec = specs[u.kit],
        live = u.respawn <= 0,
        smooth = (rate: number) => 1 - Math.exp(-dt * rate)
      ads += ((u.ads && live ? 1 : 0) - ads) * smooth(u.kit === 2 ? 13 : 18)
      const running =
        sprint && u.grounded && u.move > 6.4 && !u.ads && shot > 0.35 && u.reload <= 0 && u.slide <= 0
      run += ((running ? 1 : 0) - run) * smooth(11)
      tilt += ((u.slide > 0 ? 1 : 0) - tilt) * smooth(14)
      raise *= Math.exp(-dt * 8)
      toss = Math.max(0, toss - dt * 2.6)
      shot += dt
      if (inspect)
        inspect = inspect > 2.6 || u.reload > 0 || u.ads || running || toss || !live ? 0 : inspect + dt
      const bob = quiet || !u.grounded || u.slide > 0 ? 0 : Math.min(1, u.move / 9)
      pace += u.move * dt * 1.15
      swayX.step(dt, T.MathUtils.clamp(turnX / dt, -9, 9) * 0.012)
      swayY.step(dt, T.MathUtils.clamp(turnY / dt, -9, 9) * 0.012)
      for (const s of [back, climb, yaw, drop]) s.step(dt)
      const p = reloadProgress(u),
        dry = !u.reloadFrom,
        busy = u.reload > 0 ? ease(p, 0, 0.13) * (1 - ease(p, 0.86, 1)) : 0,
        free = 1 - ads,
        look = inspect ? ease(inspect, 0, 0.35) * (1 - ease(inspect, 2.2, 2.6)) : 0,
        check = ease(inspect, 0.5, 0.92) * (1 - ease(inspect, 1.12, 1.45)),
        swivel = ease(inspect, 1.18, 1.8),
        breathe = quiet ? 0 : Math.sin(t * 1.7) * 0.0035,
        throwing = Math.sin(Math.min(1, toss) * Math.PI),
        sounds: ('relay' | 'snap' | 'clank')[] = []
      rigs.forEach((g, i) => (g.root.visible = live && i === u.kit && !(i === 2 && ads > 0.86)))
      const { root, mag, spent, slide, left, right, flash } = rigs[u.kit]
      root.position.set(
        mix(0.205, 0, ads) +
          (Math.cos(pace * 0.5) * 0.016 * bob - swayX.x * 0.55) * (0.15 + free * 0.85) -
          run * 0.05 -
          look * (0.09 + swivel * 0.12) -
          tilt * 0.03 * free,
        mix(-0.215, -spec.sight, ads) +
          (Math.abs(Math.sin(pace * 0.5)) * 0.017 * bob + breathe + swayY.x * 0.5) * (0.1 + free * 0.9) -
          raise * 0.42 -
          run * 0.055 -
          throwing * 0.1 +
          drop.x * 0.06 * free +
          busy * 0.115,
        mix(-0.62, spec.near, ads) + back.x * (1 - ads * 0.35) - busy * 0.075 + look * 0.1 + run * 0.05,
      )
      root.position.multiplyScalar(0.2)
      root.rotation.set(
        climb.x * (1 - ads * 0.72) +
          raise * 0.7 -
          run * 0.34 +
          swayY.x * 0.9 * free +
          busy * 0.11 +
          look * (0.26 + swivel * 0.12) -
          throwing * 0.2,
        mix(0.075, 0, ads) +
          run * 0.72 -
          swayX.x * 1.2 * free +
          yaw.x * (0.12 * free + 0.03) +
          busy * 0.2 +
          look * mix(0.97, -0.88, swivel),
        (0.02 - swayX.x * 1.3 + tilt * 0.42 + Math.cos(pace * 0.5) * 0.02 * bob) * free +
          run * 0.24 -
          busy * (dry ? 0.49 : 0.31) -
          look * (mix(0.5, -0.4, swivel) + 0.22 * check),
      )
      // The support hand carries the magazine, then works the action.
      const shells = u.kit === 1
      right.position.set(0.004, -0.085, u.kit === 3 ? 0.155 : 0.195)
      right.rotation.set(0.35, 0, -0.2)
      mag.position.set(0, 0, 0)
      mag.rotation.set(0, 0, 0)
      slide.position.set(0, 0, 0)
      mag.visible = !shells
      spent.visible = false
      const hand = [...spec.hold, 0]
      const go = (f: number, ...to: number[]) => to.forEach((v, i) => (hand[i] = mix(hand[i], v, f)))
      const cycle = shells ? 0.42 : u.kit === 2 ? 0.2 : 0.07,
        rack = shot < cycle ? Math.sin((Math.PI * Math.max(0, shot - (shells ? 0.08 : 0))) / cycle) : 0
      if (shells) {
        const pump = rack + (dry && p > 0.91 ? Math.sin(Math.PI * ease(p, 0.91, 1)) : 0)
        slide.position.z = pump * 0.12
        hand[2] += pump * 0.12
      } else slide.position.z = rack * 0.05
      let now = 0
      if (u.reload > 0 && shells) {
        const k = insertPhase(u),
          f = k - Math.floor(k)
        const near = f < 0.7 ? ease(f, 0, 0.65) : 1 - ease(f, 0.7, 1)
        go(busy, mix(-0.12, 0, near), mix(-0.36, -0.13, near), mix(0.1, -0.05, near), 0.3)
        mag.visible = k > 0 && k < kits[1].max - u.reloadFrom && f < 0.72
        mag.position.set(hand[0], hand[1] + 0.12, hand[2] + 0.05)
        now = dry && p > 0.94 ? 9 : Math.floor(k + 0.28)
        if (now > stage) sounds.push(now === 9 ? 'clank' : 'relay')
      } else if (u.reload > 0) {
        const gone = ease(p, 0.14, 0.3) * (1 - ease(p, 0.42, 0.58)),
          pull = ease(p, 0.7, 0.77) * (1 - ease(p, 0.79, 0.82))
        go(ease(p, 0.05, 0.14), 0, -0.2, 0, 0.25)
        mag.position.set(0, -0.33 * gone, 0.025 * gone)
        mag.rotation.x = 0.35 * gone
        hand[1] -= 0.31 * gone
        hand[2] += 0.025 * gone
        if (dry) {
          // Release the empty mag before the support hand brings up a fresh one.
          spent.visible = p >= 0.14 && p < 0.49
          if (spent.visible) {
            const elapsed = (p - 0.14) * kits[u.kit].reload
            spent.position.set(elapsed * 0.14, -4.9 * elapsed ** 2, -0.15 * elapsed)
            spent.rotation.set(elapsed * 0.74, 0, elapsed * 0.83)
          }
          mag.visible = p < 0.14 || p > 0.34
          hand[0] -= 0.15 * gone
          mag.position.x -= 0.15 * gone
          go(ease(p, 0.62, 0.7), -0.05, 0.02, 0.01, -0.5)
          slide.position.z = pull * 0.09
          hand[2] += pull * 0.09
        } else {
          // Retain the old magazine and go straight back to the foregrip.
          mag.position.x -= gone * 0.11
          hand[0] -= gone * 0.11
        }
        go(ease(p, dry ? 0.86 : 0.66, 1), ...spec.hold, 0)
        now = dry && p > 0.79 ? 3 : p > 0.57 ? 2 : p > 0.15 ? 1 : 0
        if (now > stage) {
          sounds.push((['relay', 'snap', 'clank'] as const)[now - 1])
          if (now === 2) climb.v += 1.1
        }
      }
      stage = u.reload > 0 ? Math.max(stage, now) : 0
      // Bring the receiver into view and check the feed, then roll to the other side.
      if (check) {
        go(check, -0.045, shells ? -0.09 : 0.01, 0.025, -0.48)
        slide.position.z += check * (shells ? 0.045 : 0.024)
      }
      if ((inspect >= 0.86 && inspect - dt < 0.86) || (inspect >= 1.33 && inspect - dt < 1.33))
        sounds.push('relay')
      go(throwing, -0.24, 0.1, -0.3, -0.7)
      left.position.set(hand[0], hand[1], hand[2])
      left.rotation.set(-hand[3] * 0.5, 0, hand[3])
      flash.visible = shot < 0.045 && !quiet
      flash.rotation.z = u.serial * 1.7
      flash.scale.setScalar((0.75 + (u.serial % 3) * 0.2) * (shells ? 1.7 : u.kit === 3 ? 0.65 : 1))
      return sounds
    },
  }
}
