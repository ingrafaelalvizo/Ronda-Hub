// Moving things that nobody drives: commuters, trams and people on the sidewalks.
import * as T from 'three'
import type { World } from '../common/stage'
import { clamp, gap, rng } from '../common/net'
import { inCut, streetTraffic } from './metro'
import { commuter, commuterLamps } from './body'
import { Kit, Quads, Blocks, facade, glowMaterial, instances, neon, scatter, pool, solid } from './kit'
import type { Driver } from './course'
type Wreck = { i: number; x: number; z: number; yaw: number }
const paints = [0x8b98a6, 0xf4f1ea, 0x2d4c74, 0xa2402f, 0x23272f, 0x5e8f7d, 0xd8c39a, 0x6a2f3f]
export function traffic(w: World, parked: T.Matrix4[], live: boolean) {
  const cars = live ? streetTraffic(0) : [],
    kinds = cars.map((_, i) => [0, 1, 0, 2, 0, 1, 3][i % 7]),
    root = w.group(w.scene),
    paint = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.32,
      metalness: 0.25,
      envMapIntensity: 1.2,
    })
  const shapes = [0, 1, 2, 3].map(commuter),
    [headShape, tailShape] = commuterLamps()
  const still = [0, 2, 3].map((k, n) => ({ k, list: parked.filter((_, i) => i % 3 === n) }))
  let q = 0
  for (const { k, list } of still)
    if (list.length)
      scatter(root, shapes[k].clone(), paint, list, { colors: list.map(() => paints[q++ % paints.length]) })
  if (!live) return () => []
  const blank = cars.map(() => new T.Matrix4())
  const bodies = [0, 1, 2, 3].map((k) => {
    const own = kinds.flatMap((v, i) => (v === k ? [i] : []))
    const m = instances(
      root,
      shapes[k],
      paint,
      own.map(() => new T.Matrix4()),
      own.map((i) => (k === 1 ? 0xffb81f : paints[i % paints.length])),
    )
    m.frustumCulled = false
    m.layers.enable(1)
    return { m, own }
  })
  const lampMaterial = neon(1.2, 3.4)
  const heads = instances(root, headShape, lampMaterial, blank),
    tails = instances(
      root,
      tailShape,
      lampMaterial,
      blank,
      cars.map(() => 0xffffff),
    )
  const flash = new Kit()
  for (const z of [-2.2, 2.2]) flash.box(0xff9a1f, 0, 0.8, z, 0.2, 0.14, 0.1)
  const blinkers = instances(root, flash.geometry(), lampMaterial, blank)
  const beam = new Quads()
  beam.ground(0, 0.04, -7.5, 5, 12, 0xffe2b4)
  const g = new T.BufferGeometry()
  const flat = beam.build(root, glowMaterial(pool(), 0.5))
  g.copy(flat.geometry)
  flat.removeFromParent()
  const beams = instances(root, g, flat.material as T.Material, blank)
  for (const m of [heads, tails, blinkers, beams]) {
    m.frustumCulled = m.castShadow = false
    m.layers.enable(1)
  }
  const o = new T.Object3D(),
    side = new T.Matrix4(),
    hidden = new T.Matrix4().makeScale(0, 0, 0),
    shown = cars.map((c) => ({ x: c.x, z: c.z, yaw: c.yaw, tilt: 0 }))
  let clock = 0
  return (dt: number, now: number, t: number, wrecks: Wreck[]) => {
    clock = Math.abs(now - clock) > 0.25 ? now : clock + dt + (now - clock) * Math.min(1, dt * 6)
    const list = streetTraffic(clock)
    list.forEach((c, i) => {
      const hit = wrecks.find((v) => v.i === i),
        s = shown[i],
        to = hit ?? c,
        far = Math.hypot(to.x - s.x, to.z - s.z) > 14,
        f = hit ? 1 - Math.exp(-dt * 18) : far ? 1 : 1 - Math.exp(-dt * 30)
      if (hit || far || s.tilt > 0.01) {
        s.x += (to.x - s.x) * f
        s.z += (to.z - s.z) * f
        s.yaw += gap(to.yaw, s.yaw) * f
      } else Object.assign(s, { x: c.x, z: c.z, yaw: c.yaw })
      s.tilt += ((hit ? 1 : 0) - s.tilt) * Math.min(1, dt * 4)
      o.position.set(s.x, 0.02, s.z)
      o.rotation.set(0, s.yaw, hit ? Math.sin(t * 22) * 0.02 : 0)
      o.updateMatrix()
      const { m, own } = bodies[kinds[i]]
      m.setMatrixAt(own.indexOf(i), o.matrix)
      heads.setMatrixAt(i, o.matrix)
      tails.setMatrixAt(i, o.matrix)
      beams.setMatrixAt(i, hit ? hidden : o.matrix)
      const blink = (hit || c.turning) && t % 0.7 < 0.38
      side.makeTranslation(hit ? 0 : (c.turning || 1) * -0.86, 0, 0)
      blinkers.setMatrixAt(i, blink ? side.premultiply(o.matrix) : hidden)
    })
    for (const m of [...bodies.map((b) => b.m), heads, tails, blinkers, beams])
      m.instanceMatrix.needsUpdate = true
    return shown
  }
}
export function trams(w: World) {
  const list = [0, 1].map((k) => {
    const g = w.group(w.scene),
      body = new Kit(),
      lights = new Kit(),
      glass = new Blocks(9999)
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 15
      body.box(k ? 0xe9e4d8 : 0xd8432f, x, 1.05, 0, 14.4, 1.1, 2.7, { round: 0.3 })
      body.box(0xf2efe6, x, 3.05, 0, 14.2, 0.5, 2.6, { round: 0.24 })
      glass.box(x, 1.5, 0, 14.2, 1.4, 2.62, 0x20262f, 4, 0.31 + i * 0.2)
      body.box(0x1d2129, x, 0.35, 0, 9, 0.5, 2)
    }
    for (const d of [-1, 1]) lights.box(0xfff2cf, d * 22.3, 1.1, 0, 0.1, 0.3, 1.6)
    body.build(g, solid(0.4, 0.2), 0, true)
    lights.build(g, neon(1.5, 4), 0, true)
    glass.build(g, facade())
    return { g, k }
  })
  return (now: number) => {
    for (const { g, k } of list) {
      // Slow down at a stop in the middle of the line.
      const lap = (now * 15 + k * 420) % 840,
        x = lap - 420
      g.position.set(k ? -x : x, 10.7, k ? 1.9 : -1.9)
    }
  }
}
const skins = [0xf0c39a, 0xc98d62, 0x8a5a3c, 0xe8b48a],
  coats = [0xd8483c, 0x2f6fa8, 0xe8b23a, 0x3c8f6c, 0x8a5bb5, 0xefe9dc, 0x39404f, 0xe67fa5]
export function crowd(w: World, blocks: [number, number][]) {
  const rand = rng(77),
    people = Array.from({ length: 90 }, (_, i) => ({
      home: blocks[i % blocks.length],
      at: rand() * 214,
      pace: (1.1 + rand() * 0.8) * (rand() > 0.5 ? 1 : -1),
      phase: rand() * 6,
      tall: 0.9 + rand() * 0.2,
      dive: 0,
      dx: 0,
      dz: 0,
      off: 0,
    }))
  const torso = new Kit(),
    head = new Kit(),
    leg = new Kit(),
    arm = new Kit()
  torso
    .tube(0xffffff, 0, 1.14, 0, 0.2, 0.62, { top: 0.23, sides: 9 })
    .ball(0xffffff, 0, 1.44, 0, 0.47, 0.22, 0.3)
  head.ball(0xffffff, 0, 1.68, 0, 0.27, 0.32, 0.29).ball(0x2a1d17, 0, 1.75, 0.035, 0.3, 0.26, 0.3)
  leg
    .box(0x2a3040, 0, -0.42, 0, 0.16, 0.84, 0.18, { round: 0.05 })
    .box(0x15171c, 0, -0.82, -0.05, 0.16, 0.1, 0.28)
  arm.box(0xffffff, 0, -0.27, 0, 0.11, 0.58, 0.12, { round: 0.04 })
  const thigh = leg.geometry(),
    sleeve = arm.geometry(),
    m = solid(0.85),
    root = w.group(w.scene),
    blank = people.map(() => new T.Matrix4()),
    coat = people.map((_, i) => coats[i % coats.length])
  const body = instances(root, torso.geometry(), m, blank, coat),
    face = instances(
      root,
      head.geometry(),
      m,
      blank,
      people.map((_, i) => skins[i % 4]),
    ),
    legs = [0, 1].map(() => instances(root, thigh, m, blank)),
    arms = [0, 1].map(() => instances(root, sleeve, m, blank, coat))
  const all = [body, face, ...legs, ...arms]
  all.forEach((o) => (o.frustumCulled = false))
  // Limbs are too thin to read in the shadow.
  for (const o of [...legs, ...arms]) o.castShadow = false
  const o = new T.Object3D(),
    limb = new T.Object3D(),
    out = new T.Matrix4()
  o.rotation.order = 'YXZ'
  return (dt: number, t: number, cars: Driver[], eye: T.Vector3, scream: (x: number, z: number) => void) => {
    let shown = 0
    const c = new T.Color()
    people.forEach((p, n) => {
      // Walk around the block, 26.6 m from its centre.
      p.at = (p.at + p.pace * dt * (p.dive > 0 ? 0 : 1) + 212.8) % 212.8
      const side = Math.floor(p.at / 53.2),
        f = (p.at % 53.2) - 26.6,
        r = 26.7
      let x = p.home[0] + [f, r, -f, -r][side],
        z = p.home[1] + [-r, f, r, -f][side],
        yaw = [-Math.PI / 2, Math.PI, Math.PI / 2, 0][side] + (p.pace < 0 ? Math.PI : 0)
      if (!p.dive)
        for (const j of cars) {
          const dx = x - j.x,
            dz = z - j.z
          if (j.speed < 13 || dx * dx + dz * dz > 90) continue
          const near = Math.abs(dx * Math.cos(j.yaw) - dz * Math.sin(j.yaw)),
            ahead = dx * j.vx + dz * j.vz
          if (ahead < 0 || near > 4.6) continue
          p.dive = 1.9
          const d = Math.hypot(p.home[0] - x, p.home[1] - z)
          p.dx = (p.home[0] - x) / d
          p.dz = (p.home[1] - z) / d
          scream(x, z)
          break
        }
      let lean = 0,
        up = 0
      if (p.dive > 0) {
        p.dive = Math.max(0, p.dive - dt)
        const s = 1.9 - p.dive,
          jump = clamp(s / 0.42, 0, 1),
          rise = clamp((s - 1.15) / 0.6, 0, 1)
        const away = jump * 2 * (1 - rise)
        x += p.dx * away
        z += p.dz * away
        up = Math.sin(jump * Math.PI) * 0.75
        lean = jump * (1 - rise) * 1.45
        yaw = Math.atan2(-p.dx, -p.dz)
      }
      // Too far away to see a step
      if (Math.abs(x - eye.x) + Math.abs(z - eye.z) > 170) return
      const i = shown++
      face.setColorAt(i, c.setHex(skins[n % 4]))
      for (const v of [body, ...arms]) v.setColorAt(i, c.setHex(coats[n % coats.length]))
      const pace = p.dive ? 13 : 7.4,
        swing = Math.sin(t * pace * Math.abs(p.pace) * 0.72 + p.phase) * (p.dive ? 0.9 : 0.55)
      if (inCut(x, z)) up -= 9
      o.position.set(x, 0.18 + up + (p.dive ? 0.16 * lean : Math.abs(swing) * 0.05), z)
      o.rotation.set(-lean, yaw, 0)
      o.scale.setScalar(p.tall)
      o.updateMatrix()
      body.setMatrixAt(i, o.matrix)
      face.setMatrixAt(i, o.matrix)
      for (const k of [0, 1]) {
        const d = k ? 1 : -1
        limb.position.set(d * 0.1, 0.88, 0)
        limb.rotation.set(swing * d, 0, 0)
        limb.updateMatrix()
        legs[k].setMatrixAt(i, out.multiplyMatrices(o.matrix, limb.matrix))
        limb.position.set(d * 0.27, 1.42, 0)
        limb.rotation.set(p.dive ? -2.6 : -swing * d * 0.8, 0, d * 0.12)
        limb.updateMatrix()
        arms[k].setMatrixAt(i, out.multiplyMatrices(o.matrix, limb.matrix))
      }
    })
    for (const v of all) {
      v.count = shown
      v.instanceMatrix.needsUpdate = true
      if (v.instanceColor) v.instanceColor.needsUpdate = true
    }
  }
}
