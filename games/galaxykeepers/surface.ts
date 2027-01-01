// Everything outside the ship: terrain, plants, buildings, pools, the bazaar and the quarry.
import * as T from 'three'
import { rng } from '../common/net'
import { moods } from './biomes'
import { Clay, clayMaterial, solid, type ClayMaterial, type Finish } from './clay'
import type { Biome } from './data'
import type { Level, V } from './ground'

// `wired` lamps follow the state of their room.
export type Glow = V & { color: number; power: number; range: number; room?: number; wired?: boolean }
export type Outdoor = {
  biome: Biome
  root: T.Group
  batches: { mesh: T.InstancedMesh; poses: T.Matrix4[]; bounds: T.Sphere[]; slots: Int32Array }[]
  glows: Glow[]
  nodes: T.Object3D[]
  pools: T.ShaderMaterial[]
  aliens: { root: T.Group; head: T.Group; n: number }[]
  spin: T.Object3D[]
}
const steel: Finish = { metal: 0.6, rough: 0.5 },
  stone: Finish = { rough: 0.95, plain: true }
const m4 = new T.Matrix4(),
  q4 = new T.Quaternion(),
  e = new T.Euler()
const place = (x: number, y: number, z: number, yaw: number, s: number, tilt = 0) =>
  m4
    .compose(new T.Vector3(x, y, z), q4.setFromEuler(e.set(tilt, yaw, tilt * 0.6)), new T.Vector3(s, s, s))
    .clone()
function batch(world: Outdoor, geo: T.BufferGeometry, mat: T.Material, at: T.Matrix4[], shadow = true) {
  if (!at.length) return
  const m = new T.InstancedMesh(geo, mat, at.length)
  at.forEach((a, i) => m.setMatrixAt(i, a))
  m.castShadow = shadow
  m.receiveShadow = true
  m.computeBoundingSphere()
  world.root.add(m)
  if (at.length * (geo.index?.count ?? 0) > 15000) {
    const bounds = at.map((pose) => geo.boundingSphere!.clone().applyMatrix4(pose))
    const slots = Int32Array.from(at, (_, i) => i)
    world.batches.push({ mesh: m, bounds, poses: at, slots })
  }
  return m
}
const frustum = new T.Frustum(),
  bound = new T.Sphere()
// A single instanced patch can cover the whole planet. Compact its visible
// instances in place and keep the nearby off-camera trees that cast shadows.
export function visibleScenery(world: Outdoor, camera: T.Camera) {
  if (!world.batches.length) return
  camera.updateMatrixWorld()
  frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  // Do not submit a forest beyond the opaque fog bank.
  const fog = moods[world.biome].fog[1] + 4
  for (const { mesh, poses, bounds, slots } of world.batches) {
    let count = 0,
      changed = false
    for (let i = 0; i < bounds.length; i++) {
      bound.copy(bounds[i])
      bound.center.y += world.root.position.y
      bound.radius += 0.7 // wind and camera shake
      if (bound.center.distanceToSquared(camera.position) > (fog + bound.radius) ** 2) continue
      if (
        !frustum.intersectsSphere(bound) &&
        (!mesh.castShadow || bound.center.distanceToSquared(camera.position) > (22 + bound.radius) ** 2)
      )
        continue
      if (slots[count] !== i) {
        slots[count] = i
        mesh.setMatrixAt(count, poses[i])
        changed = true
      }
      count++
    }
    if (changed) mesh.instanceMatrix.needsUpdate = true
    mesh.count = count
    mesh.visible = count > 0
  }
}
// Hand-shaped props. `n` picks one of four variants.
function tree(biome: Biome, n: number) {
  const c = new Clay(),
    r = rng(50 + n * 7)
  if (biome === 'jungle') {
    const bend = (n - 1.5) * 0.5
    let at: [number, number, number] = [0, -0.4, 0]
    for (let i = 0; i < 5; i++) {
      const next: [number, number, number] = [
        Math.sin(i * 0.8 + n) * 0.28 + bend * i * 0.16,
        0.9 + i * 1.35,
        Math.cos(i + n) * 0.22,
      ]
      c.limb(0x4a3b2a, at, next, 0.4 - i * 0.055, 0.35 - i * 0.055, stone)
      at = next
    }
    for (let i = 0; i < 6; i++)
      c.limb(
        0x3f3224,
        [0, 0.3, 0],
        [Math.cos(i * 1.05) * 1.1, -0.3, Math.sin(i * 1.05) * 1.1],
        0.18,
        0.05,
        stone,
      )
    // Layer a ragged canopy of low-poly fronds around the trunk.
    for (let k = 0; k < 11; k++) {
      const a = k * 2.4,
        spread = k < 7 ? 1.25 : 0.68
      c.gem(
        [0x162f25, 0x23402f, 0x354e34][k % 3],
        at[0] + Math.sin(a) * spread,
        at[1] + 0.1 + k * 0.094,
        at[2] + Math.cos(a) * spread,
        1.6,
        0.65,
        2.8,
        { rot: [0.12, a, Math.sin(k) * 0.3], rough: 0.88 },
      )
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7,
        q = 1.2 + r() * 0.7
      c.limb(
        0x3e5732,
        [at[0] + Math.cos(a) * q, at[1] + 0.2, at[2] + Math.sin(a) * q],
        [at[0] + Math.cos(a) * (q + 0.2), at[1] - 1.4 - r() * 1.6, at[2] + Math.sin(a) * (q + 0.2)],
        0.035,
        0.012,
        { plain: true, sides: 5 },
      )
    }
    for (let i = 0; i < 4; i++)
      c.gem(
        0xc1b069,
        at[0] + Math.cos(i * 1.6 + n) * 1.1,
        at[1] - 0.4,
        at[2] + Math.sin(i * 1.6 + n) * 1.1,
        0.2,
        0.26,
        0.2,
        { glow: 0.65 },
      )
  } else if (biome === 'frost') {
    c.limb(0x4d3f38, [0, -0.4, 0], [0.1, 6.2, 0], 0.26, 0.07, stone)
    for (let i = 0; i < 5; i++) {
      const y = 1.7 + i * 1.02,
        w = 2.9 - i * 0.48
      c.cone(0x2f5a58, 0.03 * i, y + 0.5, 0, w, 1.7, w, { ...stone, sides: 9, rot: [0.03 * n, i, 0] })
      c.cone(0xeaf6fb, 0.03 * i, y + 0.72, 0, w * 0.82, 1.35, w * 0.82, {
        ...stone,
        sides: 9,
        rot: [0.03 * n, i, 0],
      })
    }
  } else if (biome === 'cinder') {
    // Burnt trunk split by embers.
    let at: [number, number, number] = [0, -0.4, 0]
    for (let i = 0; i < 4; i++) {
      const next: [number, number, number] = [
        Math.sin(i * 1.4 + n) * 0.35,
        1 + i * 1.4,
        Math.cos(i * 1.7 + n) * 0.3,
      ]
      c.limb(0x1f1918, at, next, 0.36 - i * 0.07, 0.28 - i * 0.07, { plain: true, rough: 1, sides: 7 })
      c.limb(
        0xff6a24,
        [at[0] + 0.02, at[1] + 0.2, at[2]],
        [next[0], next[1] - 0.1, next[2] - 0.1],
        0.33 - i * 0.07,
        0.2 - i * 0.05,
        { plain: true, glow: 1.6, sides: 5 },
      )
      const a = i * 2.2 + n
      c.limb(
        0x1f1918,
        next,
        [next[0] + Math.cos(a) * 1.4, next[1] + 1, next[2] + Math.sin(a) * 1.4],
        0.12,
        0.02,
        { plain: true, rough: 1, sides: 6 },
      )
      at = next
    }
  } else if (biome === 'violet') {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + n,
        h = i ? 2 + r() * 2.6 : 6.4
      c.at(
        i ? Math.cos(a) * 0.42 : 0,
        -0.3,
        i ? Math.sin(a) * 0.42 : 0,
        i ? Math.sin(a) * 0.38 : 0.06,
        a,
        i ? -Math.cos(a) * 0.38 : 0.04,
        () => {
          c.tube(i % 2 ? 0x264449 : 0x4e706b, 0, h / 2, 0, i ? 0.5 : 0.82, h, i ? 0.5 : 0.82, {
            sides: 6,
            top: 0.42,
            rough: 0.15,
            glow: 0.35,
            bevel: 0.02,
          })
          c.cone(0xa1bfab, 0, h + 0.25, 0, i ? 0.44 : 0.7, 0.6, i ? 0.44 : 0.7, {
            sides: 6,
            rough: 0.12,
            glow: 0.7,
          })
        },
      )
    }
  } else if (biome === 'bones') {
    // A rib that curls out of the sand.
    let at: [number, number, number] = [0, -0.6, 0]
    for (let i = 0; i < 7; i++) {
      const a = i * 0.24
      const next: [number, number, number] = [
        Math.sin(a) * i * 0.42,
        0.6 + i * 1.02 - i * i * 0.04,
        (n - 1.5) * 0.06 * i,
      ]
      c.limb(i % 2 ? 0xe4d7b8 : 0xd8c9a4, at, next, 0.4 - i * 0.045, 0.36 - i * 0.045, {
        plain: true,
        rough: 0.6,
      })
      at = next
    }
    c.ball(0xd8c9a4, 0, 0, 0, 1.2, 0.7, 1.2, { rough: 0.7 })
  } else if (biome === 'pines') {
    // Bare trunks with a dark crown lost in the fog far above.
    const lean = (n - 1.5) * 0.12
    c.limb(0x2a2724, [0, -0.5, 0], [lean * 2, 4.5, 0.05], 0.24, 0.19, stone)
    c.limb(0x262320, [lean * 2, 4.5, 0.05], [lean * 3, 9.6, -0.05], 0.19, 0.06, stone)
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + n,
        y = 1.5 + i * 0.52,
        l = 0.35 + r() * 0.95
      c.limb(
        0x24211f,
        [lean * y * 0.45, y, 0],
        [lean * y * 0.45 + Math.cos(a) * l, y - 0.12 - r() * 0.4, Math.sin(a) * l],
        0.045,
        0.008,
        { plain: true, rough: 1, sides: 5 },
      )
    }
    for (let i = 0; i < 6; i++) {
      const w = 2.5 - i * 0.36
      c.cone([0x1d2624, 0x232d2a][i % 2], lean * 2.6, 6.1 + i * 0.72, 0, w, 1.25, w * 0.9, {
        rough: 1,
        sides: 7,
        rot: [0.05 * (n - 1), i * 1.1, 0.04],
      })
    }
  } else if (biome === 'rust') {
    // Leaning pylons and torn hull ribs.
    const t = (n - 1.5) * 0.11,
      rusty: Finish = { rough: 0.95, metal: 0.25 }
    for (const k of [-1, 1]) {
      c.limb(0x6a3d24, [k * 0.5, -0.5, 0.35], [k * 0.16 + t * 5, 6.4, 0], 0.11, 0.07, rusty)
      c.limb(0x59341f, [k * 0.5, -0.5, -0.35], [k * 0.16 + t * 5, 6.4, 0], 0.1, 0.06, rusty)
    }
    for (let i = 0; i < 5; i++) {
      const y = 0.7 + i * 1.2,
        w = 0.5 - y * 0.05
      c.limb(0x7c4a2a, [-w + t * y * 0.78, y, 0.2], [w + t * y * 0.78, y + 0.8, -0.2], 0.05, 0.04, rusty)
      c.limb(0x4a2c1c, [w + t * y * 0.78, y, 0.2], [-w + t * y * 0.78, y + 0.8, -0.2], 0.045, 0.04, rusty)
    }
    c.limb(0x6a3d24, [t * 5 - 1.5, 6.1, 0], [t * 5 + 1.2, 6.5, 0], 0.08, 0.05, rusty)
    c.box(0x3f2c22, t * 5 - 1.1, 5.3, 0, 0.7, 1.1, 0.06, { ...rusty, rot: [0.1, 0.4, 0.2] })
    for (let i = 0; i < 3; i++)
      c.limb(
        0x1c1817,
        [t * 5 - 1.3 + i * 0.9, 6.2, 0],
        [t * 5 - 1 + i * 0.8, 3.4 - i * 0.5, 0.3],
        0.02,
        0.012,
        {
          plain: true,
          sides: 4,
        },
      )
  } else if (biome === 'storm') {
    // Drowned pumping masts crusted with barnacles.
    c.tube(0x2c3a40, 0, 2.5, 0, 0.62, 6, 0.62, {
      rough: 0.8,
      metal: 0.3,
      sides: 10,
      rot: [0, 0, (n - 1.5) * 0.07],
    })
    c.tube(0x6b3c2a, 0, 4.9, 0, 0.9, 0.22, 0.9, { rough: 0.9, sides: 12 })
    c.tube(0x3c4d54, (n - 1.5) * -0.4, 5.7, 0, 0.34, 1.5, 0.34, { rough: 0.6, metal: 0.4 })
    for (let i = 0; i < 16; i++) {
      const a = r() * 6.28,
        y = r() ** 2 * 3
      c.gem(
        [0x8d9a94, 0x4b5a58, 0x39514a][i % 3],
        Math.cos(a) * 0.34,
        y,
        Math.sin(a) * 0.34,
        0.2,
        0.18,
        0.2,
        {
          rough: 0.9,
          rot: [a, a, 0],
        },
      )
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + n
      c.limb(
        0x25392f,
        [Math.cos(a) * 0.45, 4.8, Math.sin(a) * 0.45],
        [Math.cos(a) * 0.6, 2.8 - r() * 1.6, Math.sin(a) * 0.6],
        0.045,
        0.012,
        { plain: true, sides: 5 },
      )
    }
  } else if (biome === 'flesh') {
    // A spine that grew out of the soil, with a sac on top.
    let at: [number, number, number] = [0, -0.5, 0]
    for (let i = 0; i < 8; i++) {
      const a = i * 0.34 + n,
        next: [number, number, number] = [Math.sin(a) * 0.55, 0.45 + i * 0.78, Math.cos(a) * 0.35]
      c.limb(0x6b2a2a, at, next, 0.34 - i * 0.03, 0.3 - i * 0.03, { plain: true, rough: 0.35, sides: 8 })
      for (const k of [-1, 1])
        c.limb(
          0xc9a892,
          next,
          [next[0] + k * (0.75 - i * 0.05), next[1] + 0.28, next[2] + 0.2 * k],
          0.07,
          0.012,
          { plain: true, rough: 0.5, sides: 5 },
        )
      at = next
    }
    c.ball(0x8c2f2c, at[0], at[1] + 0.4, at[2], 1.3, 1.5, 1.25, { rough: 0.22 })
    c.ball(0xff6a4a, at[0] + 0.1, at[1] + 0.35, at[2] - 0.42, 0.55, 0.7, 0.4, { rough: 0.2, glow: 0.45 })
    for (let i = 0; i < 6; i++)
      c.limb(0x4a1a1c, [0, 0.1, 0], [Math.cos(i * 1.05) * 1.5, -0.25, Math.sin(i * 1.05) * 1.5], 0.15, 0.03, {
        plain: true,
        rough: 0.4,
        sides: 6,
      })
  } else if (biome === 'void') {
    // Slabs of black glass. Too regular to be rock.
    const h = [7.4, 5.6, 9, 4.6][n]
    c.box(0x0b0c12, 0, h / 2 - 0.5, 0, 0.95, h, 0.38, {
      rough: 0.08,
      metal: 0.55,
      bevel: 0.02,
      rot: [0, 0, (n - 1.5) * 0.04],
    })
    c.box(0x5f7cff, 0.478, h * 0.42, 0, 0.012, h * 0.5, 0.05, { glow: 0.5 })
    for (let i = 0; i < 4; i++)
      c.gem(0x11131b, (r() - 0.5) * 2.2, h * 0.5 + i * 0.9, (r() - 0.5) * 1.8, 0.3, 0.6, 0.22, {
        rough: 0.1,
        metal: 0.5,
        rot: [r() * 3, r() * 3, 0],
      })
  } else {
    // Quarry marker mast.
    c.limb(0x7d838f, [0, -0.3, 0], [0, 5.5, 0], 0.1, 0.05, steel)
    c.box(0xd9622b, 0, 1.0, 0, 0.7, 0.9, 0.7, { ...steel, bevel: 0.05 })
    c.ball(0xffd08a, 0, 5.7, 0, 0.34, 0.34, 0.34, { glow: 3 })
    for (let i = 0; i < 3; i++)
      c.limb(
        0x7d838f,
        [0, 2.6, 0],
        [Math.cos(i * 2.09 + n) * 1.1, -0.3, Math.sin(i * 2.09 + n) * 1.1],
        0.05,
        0.04,
        steel,
      )
  }
  return c.build()
}
function rock(biome: Biome, n: number) {
  const c = new Clay(),
    r = rng(150 + n * 13),
    color = moods[biome].ground[2]
  for (let i = 0; i < 4; i++) {
    const w = i ? 0.8 + r() * 0.8 : 2
    c.gem(
      color,
      i ? (r() - 0.5) * 1.8 : 0,
      i ? 0.2 : 0.45,
      i ? (r() - 0.5) * 1.8 : 0,
      w,
      w * (0.7 + r() * 0.4),
      w * (0.8 + r() * 0.4),
      { rough: 0.95, rot: [r() * 3, r() * 3, r() * 3] },
    )
  }
  if (biome === 'violet')
    for (let i = 0; i < 4; i++)
      c.tube(0x4e706b, (r() - 0.5) * 1.3, 0.8, (r() - 0.5) * 1.3, 0.2, 1.1, 0.2, {
        sides: 6,
        top: 0.1,
        glow: 0.8,
        rough: 0.1,
        rot: [r() - 0.5, 0, r() - 0.5],
      })
  if (biome === 'cinder')
    for (let i = 0; i < 3; i++)
      c.gem(0xff6a24, (r() - 0.5) * 1.2, 0.35, (r() - 0.5) * 1.2, 0.5, 0.35, 0.5, { glow: 1.8 })
  return c.build()
}
function relic(biome: Biome, n: number) {
  const c = new Clay(),
    s: Finish = stone,
    m = moods[biome]
  if (n === 0) {
    // Broken pillar.
    c.tube(m.wall, 0, 0.2, 0, 1.5, 0.6, 1.5, { ...s, sides: 8 })
    c.tube(m.wall, 0, 1.4, 0, 0.95, 2, 0.95, { ...s, sides: 10, rot: [0.05, 0, 0.06] })
    c.tube(m.wall, 1.1, 0.4, 0.5, 0.9, 1.3, 0.9, { ...s, sides: 10, rot: [1.4, 0.6, 0] })
    c.ring(m.lamp, 0, 1.9, 0, 0.49, 0.04, { rot: [Math.PI / 2, 0, 0], glow: 1.3 })
  } else if (n === 1) {
    // Watching idol.
    c.box(m.wall, 0, 0.5, 0, 1.4, 1.3, 1.2, { ...s, bevel: 0.1 })
    c.box(m.wall, 0, 1.75, 0, 1.1, 1.3, 1, { ...s, bevel: 0.14 })
    c.box(m.trim, 0, 2.1, -0.4, 1.2, 0.3, 0.5, s)
    for (const k of [-1, 1]) c.box(m.lamp, k * 0.26, 1.82, -0.51, 0.22, 0.14, 0.06, { glow: 2 })
    c.box(m.trim, 0, 1.35, -0.5, 0.5, 0.12, 0.08, s)
  } else if (n === 2) {
    // Crashed probe.
    c.ball(0x7f8794, 0, 0.6, 0, 1.6, 1.5, 1.6, steel)
    c.box(0xd9622b, 0, 0.7, 0, 1.66, 0.2, 1.66, { rough: 0.7, bevel: 0.08 })
    for (let i = 0; i < 3; i++)
      c.limb(
        0x7f8794,
        [0, 0.8, 0],
        [Math.cos(i * 2.1) * 1.7, 0.9 + i * 0.7, Math.sin(i * 2.1) * 1.7],
        0.06,
        0.03,
        steel,
      )
    c.ball(0xff5a47, 0.5, 1.1, -0.5, 0.2, 0.2, 0.2, { glow: 2.6 })
  } else {
    // Abandoned cargo stack.
    c.box(0x6f7a58, 0, 0.5, 0, 1.5, 1.1, 1.3, { rough: 0.8, bevel: 0.05 })
    c.box(0x8a5a3a, 0.2, 1.5, 0.05, 1.1, 0.9, 1, { rough: 0.8, bevel: 0.05, rot: [0, 0.4, 0] })
    c.box(0xe9b949, 0, 0.55, -0.66, 0.6, 0.16, 0.02, { rough: 0.7 })
    c.tube(0x4d5563, -1, 0.35, 0.5, 0.6, 0.9, 0.6, { ...steel, rot: [0.2, 0, 0.1] })
  }
  return c.build()
}
function tuft(biome: Biome) {
  const c = new Clay()
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.3,
      x = Math.cos(a),
      z = Math.sin(a)
    if (biome === 'jungle') {
      c.gem(i % 2 ? 0x486236 : 0x698345, x * 0.16, 0.24, z * 0.16, 0.08, 0.62, 0.02, {
        rot: [z * 0.65, -a, -x * 0.65],
        bevel: 0.006,
      })
    } else if (biome === 'frost')
      c.gem(0xd8f2fb, x * 0.2, 0.1, z * 0.2, 0.1, 0.4 + (i % 3) * 0.14, 0.1, {
        rot: [z * 0.5, 0, -x * 0.5],
        rough: 0.15,
      })
    else if (biome === 'cinder')
      c.gem(i % 3 ? 0x2a2120 : 0xff7a2e, x * 0.24, 0.05, z * 0.24, 0.24, 0.18, 0.2, {
        rot: [a, a, 0],
        glow: i % 3 ? 0 : 1.4,
      })
    else if (biome === 'violet')
      c.limb(i % 2 ? 0x527b69 : 0x97ac80, [x * 0.1, 0, z * 0.1], [x * 0.27, 0.42, z * 0.27], 0.018, 0.012, {
        plain: true,
        sides: 5,
        glow: 0.9,
      }).gem(i % 2 ? 0x527b69 : 0x97ac80, x * 0.27, 0.42, z * 0.27, 0.1, 0.11, 0.1, { glow: 1.6 })
    else if (biome === 'bones')
      c.gem(i % 2 ? 0x9a8658 : 0xb8a06c, x * 0.14, 0.2, z * 0.14, 0.03, 0.5, 0.02, {
        rot: [z * 0.6, -a, -x * 0.6],
        bevel: 0.005,
      })
    else if (biome === 'pines')
      c.gem(i % 2 ? 0x4a4f47 : 0x35403a, x * 0.16, 0.2, z * 0.16, 0.04, 0.5, 0.02, {
        rot: [z * 0.7, -a, -x * 0.7],
        bevel: 0.005,
      })
    else if (biome === 'rust')
      c.gem([0x6a3d24, 0x35302c, 0x8c5a34][i % 3], x * 0.28, 0.05, z * 0.28, 0.26, 0.12, 0.16, {
        rot: [a, a * 2, 0.3],
        metal: 0.3,
        rough: 0.9,
      })
    else if (biome === 'storm')
      c.limb(i % 2 ? 0x24382f : 0x2f4a3c, [x * 0.12, 0, z * 0.12], [x * 0.34, 0.16, z * 0.34], 0.03, 0.01, {
        plain: true,
        sides: 5,
        rough: 0.3,
      })
    else if (biome === 'flesh')
      c.limb(0x8c3a34, [x * 0.1, -0.05, z * 0.1], [x * 0.2, 0.34 + (i % 3) * 0.1, z * 0.2], 0.03, 0.02, {
        plain: true,
        sides: 5,
        rough: 0.3,
      }).ball(i % 3 ? 0xd9b6a0 : 0x1a0606, x * 0.2, 0.38 + (i % 3) * 0.1, z * 0.2, 0.08, 0.08, 0.08, {
        rough: 0.15,
      })
    else if (biome === 'void')
      c.gem(0x151720, x * 0.22, 0.12, z * 0.22, 0.07, 0.42, 0.05, {
        rot: [z * 0.3, a, -x * 0.3],
        rough: 0.1,
        metal: 0.5,
      })
    else c.gem(0x7a7d86, x * 0.3, 0.04, z * 0.3, 0.2, 0.14, 0.2, { rough: 1, rot: [a, a, 0] })
  }
  return c.build()
}
function facade(biome: Biome, small: boolean) {
  const m = moods[biome],
    c = new Clay(),
    s: Finish = { rough: 0.75, metal: biome === 'jungle' || biome === 'bones' ? 0 : 0.35 },
    w = small ? 5 : 11,
    h = small ? 3.6 : 6,
    f = 2.5
  c.box(m.wall, 0, h / 2 - 0.4, -0.2, w - 0.3, h + 0.8, 4.7, { ...s, bevel: 0.2 })
  // Stepped buttresses, a lintel and a deep doorway.
  for (const k of [-1, 1]) {
    c.box(m.trim, k * (w / 2 - 0.55), h / 2 - 0.4, 0.3, 1.1, h + 1.1, 5, { ...s, bevel: 0.12 })
    c.box(m.trim, k * (small ? 1.15 : 1.75), 1.6, f - 0.2, 0.45, 3.6, 0.8, { ...s, bevel: 0.08 })
    c.box(m.lamp, k * (small ? 1.15 : 1.75), 1.9, f + 0.23, 0.12, 1.7, 0.05, { glow: 2.2 })
    if (!small) c.tube(m.trim, k * 3.4, h + 0.9, -0.6, 0.9, 2.6, 0.9, { ...s, top: 0.34 })
  }
  c.box(m.trim, 0, small ? 3.1 : 3.75, f - 0.1, small ? 3 : 4.4, 0.7, 1, { ...s, bevel: 0.1 })
  c.box(0x0a0b0e, 0, 1.45, f - 0.12, small ? 1.9 : 3, 3, 0.1, { rough: 1 })
  c.box(0x3a3f4a, 0, 1.4, f - 0.02, small ? 1.8 : 2.9, 2.9, 0.08, { metal: 0.6, rough: 0.5 })
  c.box(0x15171c, 0, 1.4, f + 0.03, 0.06, 2.8, 0.04)
  for (let i = 0; i < 5; i++)
    c.box(i % 2 ? 0x22252d : 0xe9b949, -0.6 + i * 0.3, 0.55, f + 0.035, 0.3, 0.16, 0.03, { rough: 0.7 })
  if (!small) {
    // Emblem: an eye over the gate.
    c.ring(m.lamp, 0, 5.05, f + 0.1, 0.72, 0.09, { glow: 1.8 })
    c.ball(m.lamp, 0, 5.05, f + 0.1, 0.5, 0.5, 0.2, { glow: 2.4 })
    c.box(m.wall, 0, h + 0.3, -0.4, w * 0.6, 1, 3.4, { ...s, bevel: 0.15 })
    for (let i = 0; i < 4; i++)
      c.box(m.floor, 0, -0.1 - i * 0.02, f + 0.4 + i * 0.5, 4.6 + i * 0.5, 0.24, 0.6, stone)
  }
  return c
}
// Liquid surface that follows the dented ground.
function pool(lv: Level, o: { x: number; z: number; r: number }) {
  const [deep, light, glow] = moods[lv.biome].pool,
    pos: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    A = 32,
    R = 7,
    out = o.r + 1.2
  for (let i = 0; i <= R; i++)
    for (let k = 0; k <= A; k++) {
      const d = (i / R) * out,
        x = Math.cos((k / A) * 6.2832) * d,
        z = Math.sin((k / A) * 6.2832) * d
      pos.push(
        o.x + x,
        lv.ground.height(o.x + x, o.z + z) + 0.42 * (1 - (d / (o.r + 0.5)) ** 4) - 0.02,
        o.z + z,
      )
      uv.push(x, z)
      if (i < R && k < A) {
        const a = i * (A + 1) + k
        index.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1)
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  const mat = new T.ShaderMaterial({
    uniforms: {
      deep: { value: new T.Color(deep) },
      light: { value: new T.Color(light) },
      glow: { value: glow },
      time: { value: 0 },
      day: { value: 1 },
      r: { value: o.r },
    },
    vertexShader:
      'varying vec2 v; varying vec3 w; void main(){ v = uv; w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
    fragmentShader: `varying vec2 v; varying vec3 w; uniform vec3 deep, light; uniform float glow, time, day, r;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 q = v * .8; float a = n(q + vec2(time * .12, n(q * 2. - time * .1) * 1.4)), b = n(q * 3.1 - time * .18);
        float vein = 1. - abs(a * 2. - 1.); vein = pow(vein, 5.);
        float edge = smoothstep(r - .9, r + .3, length(v));
        vec3 c = mix(deep, light, clamp(a * .5 + b * .3 + vein * .6 + edge * .5, 0., 1.));
        vec3 view = normalize(cameraPosition - w); float f = pow(1. - max(0., view.y), 4.);
        c = c * (glow > 0. ? .5 + glow * (.35 + vein + edge * .6) : .25 + day * .9) + vec3(.5, .6, .65) * f * day * .5;
        gl_FragColor = vec4(c, 1.); }`,
  })
  const m = new T.Mesh(g, mat)
  m.receiveShadow = false
  return m
}
const cyrb = (x: number, z: number) => {
  const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return v - Math.floor(v)
}
const soft = (x: number, z: number) => {
  const i = Math.floor(x),
    j = Math.floor(z),
    f = x - i,
    g = z - j,
    a = f * f * (3 - 2 * f),
    b = g * g * (3 - 2 * g)
  return (
    (cyrb(i, j) * (1 - a) + cyrb(i + 1, j) * a) * (1 - b) +
    (cyrb(i, j + 1) * (1 - a) + cyrb(i + 1, j + 1) * a) * b
  )
}
function terrain(lv: Level, R: number, cx: number, cz: number) {
  const mood = moods[lv.biome],
    n = Math.min(170, Math.round((R * 2) / 1.35)),
    size = R * 2,
    g = new T.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2).translate(cx, 0, cz)
  const P = g.getAttribute('position') as T.BufferAttribute,
    col = new Float32Array(P.count * 3),
    surf = new Float32Array(P.count * 3)
  const [low, high, steep] = mood.ground.map((v) => new T.Color(v)),
    path = new T.Color(mood.path),
    c = new T.Color()
  const roads = lv.gates.map((t) => t.out)
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i),
      z = P.getZ(i),
      y = lv.ground.height(x, z)
    P.setY(i, y)
    const slope = Math.hypot(lv.ground.height(x + 0.8, z) - y, lv.ground.height(x, z + 0.8) - y) / 0.8
    const k = soft(x * 0.13, z * 0.13) * 0.65 + soft(x * 0.6 + 9, z * 0.6) * 0.35
    c.copy(low).lerp(high, Math.min(1, Math.max(0, k * 1.6 - 0.3)))
    c.lerp(steep, Math.min(1, Math.max(0, (slope - 0.35) * 2.2)))
    // Trodden ways lead from the ramp to every door.
    let near = Math.hypot(x, z - 10) - 4.5
    for (const o of roads) {
      const dx = o.x,
        dz = o.z - 11,
        l = dx * dx + dz * dz,
        t = Math.max(0, Math.min(1, (x * dx + (z - 11) * dz) / l)),
        w = Math.sin(t * 9) * 1.4 * Math.sin(t * Math.PI)
      near = Math.min(
        near,
        Math.hypot(x - dx * t + (dz / Math.sqrt(l)) * w, z - 11 - dz * t - (dx / Math.sqrt(l)) * w) - 1,
      )
    }
    const worn = Math.max(0, Math.min(1, 1 - near / 1.3)) * (0.55 + k * 0.45)
    c.lerp(path, worn * 0.8)
    c.toArray(col, i * 3)
    surf[i * 3] = 0.95 - (lv.biome === 'jungle' ? 0.25 * (1 - k) : 0)
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3))
  g.setAttribute('surf', new T.BufferAttribute(surf, 3))
  g.computeVertexNormals()
  return g
}
function alien(n: number, mat: ClayMaterial) {
  const root = new T.Group(),
    c = new Clay(),
    skin = [0x5fa8c9, 0xd8734a, 0x8ec34c, 0xc48ad8, 0xe0c25a, 0x6fc9b0][n % 6],
    robe = [0x6a3f5f, 0x3d5a78, 0x7a5a36, 0x38574a, 0x5a3d78, 0x7a3a34][n % 6]
  c.cone(robe, 0, 0.62, 0, 0.95, 1.5, 0.85, { rough: 0.9, sides: 12 })
  c.ball(robe, 0, 1.12, 0, 0.62, 0.42, 0.5, { rough: 0.9 })
  for (const s of [-1, 1]) {
    c.limb(robe, [s * 0.26, 1.16, 0], [s * 0.36, 0.86, -0.22], 0.1, 0.11, { rough: 0.9 })
    c.ball(skin, s * 0.36, 0.82, -0.28, 0.13, 0.12, 0.15)
  }
  c.box([0xe9b949, 0x5ce1ff, 0xff8a5a][n % 3], 0, 0.98, -0.27, 0.12, 0.12, 0.05, { glow: 1.2 })
  solid(root, c, mat)
  const head = new T.Group()
  head.position.y = 1.34
  root.add(head)
  const h = new Clay()
  if (n % 3 === 0) {
    h.ball(skin, 0, 0.2, 0, 0.42, 0.5, 0.4, { rough: 0.4 })
    for (const s of [-1, 1]) h.ball(0x101018, s * 0.1, 0.2, -0.16, 0.13, 0.18, 0.1, { rough: 0.1 })
    for (const s of [-1, 1])
      h.limb(skin, [s * 0.1, 0.42, 0], [s * 0.22, 0.74, -0.05], 0.025, 0.02).ball(
        0xffe08a,
        s * 0.22,
        0.76,
        -0.05,
        0.08,
        0.08,
        0.08,
        { glow: 1.6 },
      )
  } else if (n % 3 === 1) {
    h.box(skin, 0, 0.16, 0, 0.5, 0.36, 0.42, { rough: 0.5, bevel: 0.12 })
    h.ball(0xfff6e0, 0, 0.2, -0.18, 0.26, 0.24, 0.12, { rough: 0.2 }).ball(
      0x1a2a3a,
      0,
      0.2,
      -0.24,
      0.12,
      0.13,
      0.06,
      { rough: 0.1 },
    )
    for (const s of [-1, 1]) h.cone(skin, s * 0.3, 0.32, 0, 0.14, 0.34, 0.1, { rot: [0, 0, s * -0.9] })
  } else {
    h.ball(skin, 0, 0.14, 0, 0.36, 0.38, 0.36, { rough: 0.4 })
    for (let i = 0; i < 5; i++)
      h.limb(skin, [(i - 2) * 0.06, 0.02, -0.13], [(i - 2) * 0.09, -0.24, -0.2], 0.035, 0.012)
    for (const s of [-1, 1]) h.ball(0xffd84a, s * 0.09, 0.18, -0.15, 0.09, 0.07, 0.06, { glow: 1.2 })
  }
  solid(head, h, mat)
  return { root, head, n }
}
function market(lv: Level, o: Outdoor) {
  const c = new Clay(),
    neon = new Clay(),
    r = rng(5)
  c.box(0x565d6d, 0, -0.35, 14, 35, 0.7, 55, { metal: 0.45, rough: 0.55, bevel: 0.1 })
  c.box(0x343a48, 0, -2.4, 14, 27, 3.6, 46, { metal: 0.5, rough: 0.6, bevel: 0.4 })
  // Landing circle and a carpet street.
  c.ring(0xe9b949, 0, 0.005, 1, 10.8, 0.12, { rot: [Math.PI / 2, 0, 0], rough: 0.8 })
  c.box(0x8a3f3a, 0, 0.012, 22.5, 4.2, 0.02, 21, { rough: 0.95 })
  c.box(0xd9a24a, 0, 0.018, 22.5, 3.5, 0.02, 20.6, { rough: 0.95 })
  c.box(0x7a3632, 0, 0.024, 22.5, 3.1, 0.02, 20.2, { rough: 0.95 })
  for (const s of [-1, 1]) {
    for (let z = -11; z < 41; z += 4) {
      c.tube(0x707888, s * 16.7, 0.55, z, 0.16, 1.1, 0.16, steel)
      neon.ball(z % 8 ? 0x5ce1ff : 0xffb45a, s * 16.7, 1.2, z, 0.2, 0.2, 0.2, { glow: 2.2 })
    }
    c.box(0x707888, s * 16.7, 1.0, 14, 0.1, 0.1, 54, steel)
    c.box(0x707888, s * 16.7, 0.55, 14, 0.06, 0.06, 54, steel)
  }
  c.box(0x707888, 0, 1.0, 40.8, 33, 0.1, 0.1, steel)
  // Three counters.
  const stall = (x: number, z: number, yaw: number, w: number, color: number, sign: number) =>
    [c, neon].forEach((k) =>
      k.at(x, 0, z, 0, yaw, 0, () => {
        if (k === c) {
          c.box(0x6e5236, 0, 0.55, 0, w, 1.1, 1.8, { rough: 0.8, bevel: 0.06 })
          c.box(0xa57a4c, 0, 1.14, -0.05, w + 0.3, 0.1, 2.1, { rough: 0.6 })
          for (const s of [-1, 1])
            c.box(0x4a3626, s * (w / 2 - 0.1), 1.9, 1.1, 0.18, 3.8, 0.18, { rough: 0.8 })
          for (const s of [-1, 1])
            c.box(0x4a3626, s * (w / 2 - 0.1), 1.7, -1.1, 0.14, 3.4, 0.14, { rough: 0.8 })
          for (let i = 0; i < 7; i++)
            c.box(i % 2 ? 0xf0e4cc : color, (i - 3) * (w / 6.6), 3.6, 0, w / 6.8, 0.1, 3, {
              rough: 0.95,
              rot: [-0.2, 0, 0],
              bevel: 0.03,
            })
          for (let i = 0; i < 9; i++)
            c.box(
              [0x8a5a3a, 0x5a6a78, 0xb8923a, 0x7a3f4f][i % 4],
              (i - 4) * (w / 10),
              1.38 + (i % 3) * 0.05,
              0.5,
              0.36,
              0.4 + (i % 3) * 0.12,
              0.36,
              { rough: 0.6, rot: [0, i, 0] },
            )
          c.box(0x3a2c22, 0, 1.9, 1.4, w, 3.6, 0.14, { rough: 0.9 })
        } else {
          neon.box(sign, 0, 3.2, -1.35, w * 0.55, 0.1, 0.08, { glow: 2.6 })
          neon.box(sign, 0, 4.3, -1.2, w * 0.4, 0.55, 0.1, { glow: 1.5 })
          for (let i = 0; i < 6; i++)
            neon.ball(
              0xffd08a,
              (i - 2.5) * (w / 5.6),
              3.05 - Math.abs(i - 2.5) * -0.05,
              -1.3,
              0.16,
              0.2,
              0.16,
              { glow: 2.6 },
            )
        }
      }),
    )
  stall(0, 34.2, 0, 9, 0xb9402f, 0xffc94d)
  stall(-10.2, 24, -Math.PI / 2, 7, 0x2f7f8f, 0x5ce1ff)
  stall(10.2, 24, Math.PI / 2, 7, 0x6a4a9a, 0x74ff9c)
  // Icons: coin, wrench, cross.
  neon
    .ring(0xffc94d, 0, 5.6, 32.9, 0.62, 0.09, { glow: 2.8 })
    .box(0xffc94d, 0, 5.6, 32.9, 0.12, 0.7, 0.1, { glow: 2.8 })
  neon
    .box(0x5ce1ff, -9, 5.7, 24, 0.1, 1.3, 0.2, { glow: 2.8, rot: [0.7, 0, 0] })
    .ring(0x5ce1ff, -9, 6.2, 24.42, 0.26, 0.09, { glow: 2.8, rot: [0, Math.PI / 2, 0] })
  neon
    .box(0x74ff9c, 9, 5.6, 24, 0.1, 1.1, 0.34, { glow: 2.8 })
    .box(0x74ff9c, 9, 5.6, 24, 0.1, 0.34, 1.1, { glow: 2.8 })
  // Lantern strings and distant towers.
  for (let i = 0; i < 26; i++) {
    const t = i / 25,
      side = i % 2 ? 1 : -1
    neon.ball(
      [0xffb45a, 0xff6b6b, 0x5ce1ff][i % 3],
      side * 6.4 * Math.cos(t * 9),
      5.4 + Math.sin(t * 20) * 0.35,
      13 + t * 20,
      0.26,
      0.32,
      0.26,
      { glow: 1.9 },
    )
  }
  for (const [x, z] of [
    [-14.6, 6],
    [14.6, 8],
    [-14.6, 30],
    [14.6, 31],
  ]) {
    c.tube(0x4d5563, x, 3.4, z, 0.36, 6.8, 0.36, steel)
    neon.box(0xffc26a, x * 0.965, 6.8, z, 1.1, 0.16, 0.5, { glow: 2.4 })
    c.box(0x7a5a3a, x, 0.55, z + 2, 1.5, 1.1, 1.5, { rough: 0.8 })
    c.tube(0x3f7d4a, x, 1.4, z + 2, 1.1, 0.7, 1.1, { rough: 0.9, top: 0.2 })
    o.glows.push({ x: x * 0.9, y: 6.2, z, color: 0xffc27a, power: 26, range: 18 })
  }
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283,
      d = 60 + r() * 120,
      h = 14 + r() * 60,
      x = Math.cos(a) * d,
      z = 14 + Math.sin(a) * d
    c.box([0x353b4d, 0x3f4358, 0x2e3648][i % 3], x, -28 + h / 2, z, 7 + r() * 9, h, 7 + r() * 9, {
      rough: 0.8,
      bevel: 0.3,
    })
    for (let k = 0; k < 7; k++)
      neon.box(
        [0xffc26a, 0x5ce1ff, 0xff6bd6, 0xffe6b8][k % 4],
        x * 0.94,
        -26 + r() * h,
        14 + (z - 14) * 0.94,
        1.6 + r() * 2.4,
        0.5,
        1.6 + r() * 2.4,
        { glow: 1.4 },
      )
  }
  solid(o.root, c, clayMaterial({ detail: 0.6 }))
  solid(o.root, neon, clayMaterial(), false)
  o.glows.push(
    { x: 0, y: 3.4, z: 31, color: 0xffc94d, power: 30, range: 15 },
    { x: -7.6, y: 3.2, z: 24, color: 0x5ce1ff, power: 26, range: 14 },
    { x: 7.6, y: 3.2, z: 24, color: 0x9dff9c, power: 22, range: 14 },
  )
  const mat = clayMaterial({ rim: 0.2 })
  for (const p of lv.props) {
    const a = alien(p.n, mat)
    a.root.position.set(p.x, 0, p.z)
    a.root.rotation.y = p.yaw
    a.root.scale.setScalar(p.s * 1.15)
    o.root.add(a.root)
    o.aliens.push(a)
  }
  // Shopkeepers behind the counters face the customers.
  for (const [x, z, yaw, n] of [
    [0, 35.2, 0, 1],
    [-11.4, 24, -Math.PI / 2, 3],
    [11.4, 24, Math.PI / 2, 5],
  ]) {
    const a = alien(n, mat)
    a.root.position.set(x, 0.3, z)
    a.root.rotation.y = yaw
    a.root.scale.setScalar(1.25)
    o.root.add(a.root)
    o.aliens.push(a)
  }
}
export function outdoor(lv: Level): Outdoor {
  const o: Outdoor = {
      biome: lv.biome,
      root: new T.Group(),
      batches: [],
      glows: [],
      nodes: [],
      pools: [],
      aliens: [],
      spin: [],
    },
    mood = moods[lv.biome]
  if (lv.biome === 'market') {
    market(lv, o)
    return o
  }
  const mine = lv.biome === 'moon',
    R = lv.ground.limit + (mine ? 26 : 24),
    cx = 0,
    cz = mine ? 20 : 0
  const land = new T.Mesh(terrain(lv, R, cx, cz), clayMaterial({ detail: 0.95 }))
  land.receiveShadow = true
  land.castShadow = false
  o.root.add(land)
  const solidMat = clayMaterial({
      coat: mood.coat,
      coatAmount: ({ frost: 0.95, void: 0.25, rust: 0.5 } as Record<string, number>)[lv.biome] ?? 0.7,
      detail: 0.8,
    }),
    swayMat = clayMaterial({ sway: 0.0022, detail: 0.6 }),
    grassMat = clayMaterial({ sway: 0.22, detail: 0.4 })
  for (const kind of ['tree', 'rock', 'relic'] as const)
    for (let n = 0; n < 4; n++) {
      const list = lv.props.filter((p) => p.kind === kind && p.n === n)
      if (!list.length) continue
      const geo =
        kind === 'tree' ? tree(lv.biome, n) : kind === 'rock' ? rock(lv.biome, n) : relic(lv.biome, n)
      batch(
        o,
        geo,
        kind === 'tree' ? (lv.biome === 'jungle' ? swayMat : solidMat) : solidMat,
        list.map((p) => place(p.x, p.y - 0.1, p.z, p.yaw, p.s)),
      )
    }
  // Ground cover, thinner near the ship.
  const r = rng(lv.seed + 5),
    tufts: T.Matrix4[] = []
  for (let i = 0; i < (mine ? 260 : 2950); i++) {
    const a = r() * 6.283,
      d = Math.sqrt(r()) * (lv.ground.limit + 6),
      x = cx + Math.cos(a) * d,
      z = cz + Math.sin(a) * d
    if ((Math.abs(x) < 9 && z > -12 && z < 14) || lv.ground.pool(x, z) || soft(x * 0.13, z * 0.13) < 0.36)
      continue
    tufts.push(place(x, lv.ground.height(x, z) - 0.02, z, r() * 6.28, 0.7 + r() * 1.3))
  }
  batch(o, tuft(lv.biome), grassMat, tufts, false)
  // Distant peaks beyond the rim.
  const peaks: T.Matrix4[] = []
  for (let i = 0; i < 26; i++) {
    const a = i * 0.2417 + r() * 0.1,
      d = R + 6 + r() * 26,
      s = 14 + r() * 22
    peaks.push(
      m4
        .compose(
          new T.Vector3(cx + Math.cos(a) * d, 6 + s * 0.1, cz + Math.sin(a) * d),
          q4.setFromEuler(e.set(r(), r() * 6, r())),
          new T.Vector3(s, s * (0.9 + r()), s),
        )
        .clone(),
    )
  }
  batch(o, new Clay().gem(mood.ground[2], 0, 0, 0, 1, 1, 1, { rough: 1 }).build(), solidMat, peaks, false)
  for (const p of lv.ground.pools) {
    const m = pool(lv, p)
    o.pools.push(m.material as T.ShaderMaterial)
    o.root.add(m)
    if (mood.pool[2] > 0.5)
      o.glows.push({
        x: p.x,
        y: lv.ground.height(p.x, p.z) + 1,
        z: p.z,
        color: mood.pool[1],
        power: 14,
        range: 13,
      })
  }
  // Facility entrances.
  for (const p of lv.props.filter((q) => q.kind === 'gate' || q.kind === 'hatch')) {
    const g = new T.Group()
    g.position.set(p.x, p.y, p.z)
    g.rotation.y = p.yaw
    solid(
      g,
      facade(lv.biome, p.kind === 'hatch'),
      clayMaterial({ panels: true, coat: mood.coat, coatAmount: 0.8, detail: 0.7 }),
    )
    o.root.add(g)
    const s = Math.sin(p.yaw),
      c = Math.cos(p.yaw)
    o.glows.push({ x: p.x + s * 4.4, y: p.y + 2.6, z: p.z + c * 4.4, color: mood.lamp, power: 22, range: 15 })
  }
  // Lamp posts beside the worn path.
  const posts: T.Matrix4[] = []
  for (const [i, t] of lv.gates.entries()) {
    const dx = t.out.x,
      dz = t.out.z - 11,
      l = Math.hypot(dx, dz)
    for (let d = 7; d < l - 5; d += i ? 13 : 9) {
      const side = Math.floor(d / 9) % 2 ? 2.4 : -2.4,
        x = (dx / l) * d - (dz / l) * side,
        z = 11 + (dz / l) * d + (dx / l) * side
      if (lv.ground.hit(x, lv.ground.height(x, z), z, 0.5, 2)) continue
      const y = lv.ground.height(x, z)
      posts.push(place(x, y, z, d, 1))
      o.glows.push({ x, y: y + 2.4, z, color: mood.lamp, power: 9, range: 10 })
    }
  }
  const post = new Clay()
    .limb(0x3c414c, [0, -0.3, 0], [0, 2.1, 0], 0.06, 0.045, steel)
    .tube(0x2b303a, 0, 2.42, 0, 0.34, 0.08, 0.34, steel)
    .tube(mood.lamp, 0, 2.24, 0, 0.2, 0.28, 0.2, { glow: 2.6 })
    .box(0x3c414c, 0, 0, 0, 0.4, 0.3, 0.4, steel)
  batch(o, post.build(), clayMaterial(), posts)
  // Ore.
  const oreMat = clayMaterial({ detail: 0.6, rim: 0.2 })
  const ore = [false, true].map((crystal) => {
    const c = new Clay(),
      q = rng(crystal ? 8 : 3)
    c.gem(mood.ground[2], 0, 0.15, 0, 1.7, 0.9, 1.6, { rough: 1 })
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785,
        d = i ? 0.42 : 0
      if (crystal)
        c.tube(
          i % 2 ? 0x82b4af : 0x8a9678,
          Math.cos(a) * d,
          0.6,
          Math.sin(a) * d,
          0.22,
          0.8 + q() * 0.7,
          0.22,
          { sides: 6, top: 0.12, glow: 1.1, rough: 0.1, rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] },
        )
      else
        c.gem(
          i % 2 ? 0xe0a85a : 0xb8bcc6,
          Math.cos(a) * d * 1.2,
          0.5 + q() * 0.25,
          Math.sin(a) * d * 1.2,
          0.42,
          0.36,
          0.42,
          { metal: 0.8, rough: 0.3, rot: [i, i * 2, 0], glow: 0.12 },
        )
    }
    return c.build()
  })
  for (const n of lv.nodes) {
    const m = new T.Mesh(ore[n.crystal ? 1 : 0], oreMat)
    m.position.set(n.x, n.y, n.z)
    m.rotation.y = n.x * 3
    m.castShadow = true
    o.root.add(m)
    o.nodes.push(m)
  }
  if (mine) {
    // Quarry rig on the rim.
    const c = new Clay()
    for (const [x, z] of [
      [-26, 44],
      [25, 40],
      [-27, 6],
    ]) {
      const y = lv.ground.height(x, z)
      c.at(x, y, z, 0, x, 0, () => {
        c.box(0xd9862b, 0, 1.6, 0, 4.4, 2.6, 6, { metal: 0.3, rough: 0.6, bevel: 0.2 })
        c.box(0x2b303a, 0, 3.4, -1.6, 2.6, 1.4, 2, steel)
        c.box(0xbfe8ff, 0, 3.5, -2.62, 2.2, 0.8, 0.06, { glow: 0.9 })
        for (const s of [-1, 1]) c.box(0x2f333c, s * 2.3, 0.6, 0, 0.9, 1.4, 6.6, { rough: 0.9, bevel: 0.3 })
        c.limb(0xd9862b, [0, 3, -2], [0, 6.4, -6.5], 0.36, 0.28, steel)
        c.limb(0xd9862b, [0, 6.4, -6.5], [0, 2.4, -9.4], 0.28, 0.24, steel)
        c.cone(0x8d939f, 0, 1.2, -9.7, 1.3, 2.8, 1.3, { ...steel, rot: [Math.PI, 0, 0] })
        c.box(0xffd08a, 0, 4.2, -2.6, 0.9, 0.24, 0.2, { glow: 3 })
      })
      o.glows.push({ x: x * 0.8, y: y + 5, z: 20 + (z - 20) * 0.8, color: 0xffd08a, power: 34, range: 22 })
    }
    solid(o.root, c, clayMaterial({ detail: 0.7 }))
  }
  return o
}
