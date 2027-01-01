// Every model has length 1, faces -z and is scaled by the caller.
import * as T from 'three'
import { clamp } from '../common/net'
import type { Root, World } from '../common/stage'
import { species, type Kind } from './data'
import { paleSpots, pigments } from './coat'
import { diver } from './diver'
import { blend, fin, flex, Forge, loft, skin, tube, type Vec, type Wave } from './forge'
import { Form } from './anatomy'
import { mouthed, speck, swim, type Maker, type Pose, type Rig } from './rig'
import { arrivals } from './arrivals'
import { brutes } from './brutes'
import { swimmers } from './swimmers'

export type { Pose, Rig } from './rig'

export type Beast = {
  root: Root
  tilt: Root
  paint: (id: number) => void
  act: (p: Pose) => void
  dispose: () => void
}
const makers: Record<Kind, Maker> = {
  ...swimmers,
  ...arrivals,
  ...brutes,
  human: diver,
  turtle(r) {
    const shell = new T.SphereGeometry(0.5, 110, 64),
      at = shell.getAttribute('position'),
      tint = new Float32Array(at.count * 3),
      c = new T.Color()
    // Hexagonal scutes drawn from the nearest of a few centres.
    const heart: [number, number][] = [
      [0, -0.34],
      [0, -0.12],
      [0, 0.11],
      [0, 0.32],
      [0.24, -0.26],
      [0.27, 0],
      [0.24, 0.25],
      [-0.24, -0.26],
      [-0.27, 0],
      [-0.24, 0.25],
    ]
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i),
        y = at.getY(i),
        z = at.getZ(i)
      const d = heart.map(([a, b]) => Math.hypot(x - a, z - b)).sort((a, b) => a - b)
      const seam = clamp((d[1] - d[0]) * 14, 0, 1)
      // A ring of smaller plates follows the edge, each with a pale border.
      const rim = Math.hypot(x, z),
        plate = Math.abs((((Math.atan2(x, z) / Math.PI) * 11 + 22) % 1) - 0.5) * 2,
        edge = clamp((rim - 0.41) * 40, 0, 1),
        ring = blend(0xd9b56a, blend(0x6e5327, 0x8a6a34, clamp((0.5 - rim) * 12, 0, 1)), clamp((0.86 - plate) * 9, 0, 1))
      c.setHex(
        blend(
          blend(blend(0x3c2a17, blend(0xa8753a, 0x5f7d3c, clamp(d[0] * 5, 0, 1)), seam), ring, edge),
          blend(0xcdb478, 0xf0e0ac, clamp(seam, 0, 1)),
          clamp((-0.05 - y) * 30, 0, 1),
        ),
      )
      tint.set([c.r, c.g, c.b], i * 3)
      at.setXYZ(
        i,
        x * (0.74 + edge * 0.05 * (1 - plate * 0.3)),
        // A low dome that slopes down to a thin flared lip.
        y > 0 ? 0.2 * (2 * y) ** 1.75 + seam * 0.01 * (1 - edge) : y * 0.2,
        z * (z > 0 ? 0.82 + 0.12 * (1 - Math.abs(x) * 2) : 0.76),
      )
    }
    shell.setAttribute('color', new T.BufferAttribute(tint, 3))
    shell.computeVertexNormals()
    // The sphere is sewn together along one meridian. Share the normals there so the stitch is invisible.
    const normal = shell.getAttribute('normal')
    for (let row = 0; row <= 64; row++) {
      const a = row * 111,
        b = a + 110,
        n = new T.Vector3()
          .fromBufferAttribute(normal, a)
          .add(new T.Vector3().fromBufferAttribute(normal, b))
          .normalize()
      normal.setXYZ(a, n.x, n.y, n.z)
      normal.setXYZ(b, n.x, n.y, n.z)
    }
    const body = r.joint(r.tilt, [0, 0, 0.04])
    r.mesh(body, new Forge().shape(shell).build(), r.material({ rough: 0.42 }))
    const scale = (s: number, u: number, a = 0) =>
      speck(u, a, 0.8) > 0.12 ? 0x4c6a3a : s < -0.3 ? 0xe4dba6 : 0x9fae6c
    const head = r.joint(body, [0, 0.022, -0.43])
    // A hooked beak without teeth.
    const jaw = mouthed(
      r,
      new Form([
        [-0.18, 0.002, 0.004, 0.006, -0.012],
        [-0.172, 0.02, 0.026, 0.026, -0.01],
        [-0.135, 0.044, 0.05, 0.042, 0],
        [-0.08, 0.057, 0.059, 0.05, 0.004],
        [-0.03, 0.05, 0.05, 0.046, 0.002],
        [0.02, 0.042, 0.041, 0.041],
        [0.08, 0.05, 0.045, 0.045],
      ]),
      (s, v, a) => (v < 0.345 && s < 0.45 && s > -0.5 ? 0x6b5b35 : scale(s, v * 2.2, a)),
      { from: -0.179, to: -0.105, lip: -0.3, front: -0.35, flesh: 0xc98d84 },
      { rough: 0.5, detail: 'scales' },
      { on: head, rows: 44, sides: 26, open: 0.6, extra: (f) => f.eyes(0.041, 0.022, -0.126, 0.0125, 0x6b4a22) },
    )
    const flipper = (long: number, wide: number) =>
      fin(
        [
          [0, -wide * 0.4, wide * 0.5, 0.045],
          [long * 0.35, -wide * 0.55, wide * 0.5, 0.036],
          [long * 0.75, -wide * 0.1, wide * 0.72, 0.022],
          [long, wide * 0.5, wide * 0.8, 0.005],
        ],
        (s, u) => scale(s > 0 ? 1 : 0.2, u * 1.3, s * 3),
      )
    const limb = (x: number, z: number, long: number, wide: number, back: boolean) =>
      [1, -1].map((s) => {
        const j = r.joint(body, [x * s, -0.03, z])
        r.mesh(
          j,
          new Forge().shape(flipper(long, wide), [0, 0, 0], [1, 1, 1], [0, 0, (-s * Math.PI) / 2]).build(),
          r.material({ side: T.DoubleSide, rough: 0.55 }),
        )
        j.rotation.order = 'YZX'
        return (p: Pose, k: number) => {
          const f = p.tuck ? 1 : 0
          j.scale.setScalar(clamp(j.scale.x + (1 - f * 0.86 - j.scale.x) * Math.min(1, p.dt * 14), 0.1, 1))
          const go = Math.min(1, p.speed * 1.4 + 0.15)
          if (p.land) {
            j.rotation.y =
              s *
              ((back ? -0.8 : -0.35) +
                Math.sin(k * 1.2 + (s > 0 ? 0 : Math.PI) + (back ? Math.PI : 0)) * 0.55 * go)
            j.rotation.z = -s * 0.16
          } else if (back) {
            j.rotation.y = s * (-0.9 - Math.sin(k) * 0.15)
            j.rotation.z = Math.sin(k * 0.8) * 0.12
          } else {
            j.rotation.y = s * (-0.35 - Math.cos(k) * 0.4 * go)
            j.rotation.z = s * (Math.sin(k) * 0.75 * go + 0.05)
          }
        }
      })
    const limbs = [...limb(0.25, -0.2, 0.42, 0.17, false), ...limb(0.23, 0.26, 0.2, 0.14, true)]
    r.mesh(
      body,
      new Forge()
        .shape(
          loft(
            [
              [0.36, 0.05, 0.03, 0.02, -0.02],
              [0.42, 0.03, 0.02, 0.015, -0.02],
              [0.48, 0.006, 0.006, 0.006, -0.02],
            ],
            scale,
            8,
            10,
          ),
        )
        .build(),
      r.material(),
    )
    let k = 0
    return (p) => {
      k += p.dt * (p.land ? 5 : 2 + p.speed * 2.2 + (p.run ? 2.4 : 0))
      limbs.forEach((q) => q(p, k))
      const tuck = p.tuck ? 1 : 0
      head.position.z += (-0.43 + tuck * 0.24 - head.position.z) * Math.min(1, p.dt * 12)
      head.scale.setScalar(1.12 - (head.position.z + 0.43) * 1.25)
      head.rotation.y = -p.turn * 0.5 + Math.sin(p.t * 0.7) * 0.1
      head.rotation.x = p.bite * 0.3 + Math.sin(p.t * 1.1) * 0.05
      jaw(p)
      body.position.y = p.land ? 0 : Math.sin(k) * 0.014 * Math.min(1.5, p.speed)
    }
  },
  crab(r) {
    const body = r.joint(r.tilt, [0, 0.02, 0]),
      f = new Forge(),
      red = (s: number, u: number, a = 0) =>
        s < -0.15 ? 0xffd9a8 : speck(u, a) > 0.42 ? 0xffa36a : blend(0xc9341f, 0xef6a3a, u)
    f.shape(
      loft(
        [
          [-0.2, 0.14, 0.02, 0.02, 0.01],
          [-0.17, 0.26, 0.055, 0.05],
          [-0.07, 0.36, 0.115, 0.08],
          [0.06, 0.33, 0.12, 0.085],
          [0.17, 0.21, 0.075, 0.06],
          [0.22, 0.08, 0.02, 0.02],
        ],
        red,
        26,
        30,
      ),
    )
    for (const s of [1, -1]) {
      for (let i = 0; i < 4; i++)
        f.add(
          'cone',
          0xffc08a,
          [s * (0.27 + i * 0.026), 0.035, -0.145 + i * 0.05],
          [0.035, 0.07, 0.035],
          [0, 0, -s * 1.25],
        )
      f.add('pole', 0xd5492c, [s * 0.085, 0.12, -0.185], [0.024, 0.12, 0.024], [-0.2, 0, 0])
      f.add('ball', 0x0a0c10, [s * 0.085, 0.195, -0.2], [0.062, 0.075, 0.062])
      f.add('bead', 0xffffff, [s * 0.098, 0.215, -0.225], [0.022, 0.024, 0.02])
      f.add('ball', 0xffc9a0, [s * 0.04, 0.005, -0.2], [0.05, 0.05, 0.03])
    }
    r.mesh(body, f.build(), r.material({ rough: 0.36 }))
    const legs: { hip: Root; knee: Root; s: number; i: number }[] = []
    for (const s of [1, -1])
      for (let i = 0; i < 4; i++) {
        const hip = r.joint(body, [s * 0.27, -0.01, -0.09 + i * 0.075]),
          a = new Forge(),
          b = new Forge()
        a.shape(
          tube(
            [
              [0, 0, 0],
              [s * 0.09, 0.035, 0],
              [s * 0.18, 0.05, 0],
            ],
            0.033,
            0.024,
            (c) => (c > 0 ? 0xe0532f : 0xffb98c),
            8,
            5,
          ),
        )
        const knee = r.joint(hip, [s * 0.18, 0.05, 0])
        b.shape(
          tube(
            [
              [0, 0, 0],
              [s * 0.08, -0.07, 0],
              [s * 0.12, -0.19, 0],
            ],
            0.024,
            0.006,
            (_, u) => blend(0xe0532f, 0x5c1c14, u * u),
            8,
            6,
          ),
        )
        r.mesh(hip, a.build(), r.material({ rough: 0.4 }))
        r.mesh(knee, b.build(), r.material({ rough: 0.4 }))
        hip.rotation.y = -s * (i - 1.4) * 0.38
        legs.push({ hip, knee, s, i })
      }
    const arms = [1, -1].map((s) => {
      const arm = r.joint(body, [s * 0.24, 0.02, -0.14]),
        a = new Forge()
      a.shape(
        tube(
          [
            [0, 0, 0],
            [s * 0.12, 0.03, -0.05],
            [s * 0.13, 0.03, -0.15],
          ],
          0.036,
          0.04,
          0xdc4c2a,
          9,
          8,
        ),
      )
      r.mesh(arm, a.build(), r.material({ rough: 0.4 }))
      const hand = r.joint(arm, [s * 0.13, 0.03, -0.16]),
        big = s > 0 ? 1.18 : 0.92,
        claw = (up: number) =>
          loft(
            [
              [-0.2, 0.004, 0.004, 0.004, up * 0.012],
              [-0.15, 0.022, 0.026, 0.022, up * 0.034],
              [-0.08, 0.036, 0.034, 0.03, up * 0.04],
              [0, 0.045, 0.034, 0.03, up * 0.012],
            ],
            (_, u) => (u < 0.3 ? 0x5c1c14 : blend(0x8c2416, 0xef6a3a, u)),
            14,
            12,
          )
      const palm = new Forge()
      palm.add('ball', 0xe65a34, [0, 0, -0.03], [0.12, 0.115, 0.15])
      palm.shape(claw(-1), [0, -0.012, -0.075])
      r.mesh(hand, palm.build(), r.material({ rough: 0.35 }))
      const thumb = r.joint(hand, [0, 0.022, -0.07])
      r.mesh(thumb, new Forge().shape(claw(1)).build(), r.material({ rough: 0.35 }))
      hand.scale.setScalar(big)
      return { arm, hand, thumb, s }
    })
    let k = 0
    return (p) => {
      k += p.dt * Math.min(20, 2 + p.speed * 7)
      const go = Math.min(1, p.speed * 0.8)
      for (const { hip, knee, s, i } of legs) {
        const w = k + i * 1.57 + (s > 0 ? 0 : Math.PI)
        hip.rotation.z = s * (0.12 + Math.max(0, Math.sin(w)) * 0.5 * go)
        hip.rotation.y = -s * (i - 1.4) * 0.38 + Math.cos(w) * 0.3 * go
        knee.rotation.z = s * (-0.05 - Math.max(0, Math.sin(w)) * 0.35 * go) + (p.air ? s * 0.6 : 0)
      }
      for (const { arm, hand, thumb, s } of arms) {
        const snap = Math.max(0, Math.sin(p.t * 1.7 + s)) ** 8 * 0.4
        arm.rotation.x = p.bite * 0.5 + Math.sin(p.t * 1.3 + s) * 0.07 - (p.dash ? 0.4 : 0)
        arm.rotation.y = -s * (0.25 * p.bite) + s * 0.12
        hand.rotation.y = s * 0.35
        thumb.rotation.x = -0.12 - snap - (1 - Math.abs(p.bite * 2 - 1)) * 0.75 - (p.dash ? 0.6 : 0)
      }
      body.position.y = 0.02 + Math.abs(Math.sin(k)) * 0.02 * go
      body.rotation.z = Math.sin(k) * 0.05 * go
      body.scale.y = 1 + Math.sin(p.t * 2) * 0.015
    }
  },
  octopus(r) {
    const head = r.joint(r.tilt, [0, 0.02, 0]),
      f = new Forge(),
      hide = (s: number, u: number, a = 0) =>
        speck(u, a, 0.7) > 0.45 ? 0xffb199 : blend(0xf08a78, 0xb03a54, clamp(0.5 + s * 0.5 - u * 0.1, 0, 1))
    // Mantle leans back over the arms.
    f.shape(
      loft(
        [
          [-0.134, 0, 0, 0, 0.02],
          [-0.12, 0.05, 0.05, 0.05, 0.02],
          [-0.07, 0.115, 0.11, 0.09, 0.04],
          [0.02, 0.12, 0.125, 0.09, 0.07],
          [0.14, 0.17, 0.17, 0.13, 0.12],
          [0.27, 0.17, 0.165, 0.14, 0.14],
          [0.37, 0.1, 0.1, 0.09, 0.13],
          [0.42, 0, 0, 0, 0.12],
        ],
        hide,
        40,
        28,
      ),
    )
    for (const s of [1, -1]) {
      f.add('ball', 0xe07a70, [s * 0.09, 0.135, -0.045], [0.085, 0.09, 0.09])
      f.add('ball', 0xffe9b0, [s * 0.112, 0.145, -0.062], [0.056, 0.064, 0.066])
      f.add('box', 0x120c10, [s * 0.137, 0.145, -0.072], [0.012, 0.016, 0.046])
      f.add('bead', 0xffffff, [s * 0.138, 0.16, -0.084], [0.012, 0.014, 0.014])
    }
    f.shape(
      tube(
        [
          [0.1, 0.03, 0.02],
          [0.15, 0.03, 0.06],
          [0.16, 0.05, 0.11],
        ],
        0.035,
        0.026,
        0xd86a68,
        9,
        6,
      ),
    )
    r.mesh(head, f.build(), r.material({ rough: 0.38 }))
    // Eight arms bent on the GPU: every vertex stores its arm angle, the distance along it and its ring angle.
    const rows = 26,
      sides = 9,
      data: number[] = [],
      tint: number[] = [],
      index: number[] = [],
      c = new T.Color()
    for (let k = 0; k < 8; k++) {
      const base = (k * (sides + 1) * (rows + 1)) | 0
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= sides; i++) {
          const a = (i / sides) * Math.PI * 2
          data.push(((k + 0.5) / 8) * Math.PI * 2, j / rows, a)
          c.setHex(
            Math.cos(a) < -0.45
              ? Math.floor(j * 0.9) % 2
                ? 0xffe3d2
                : 0xe9a79b
              : blend(0xc24b5e, 0xf29a84, j / rows),
          )
          tint.push(c.r, c.g, c.b)
          if (j < rows && i < sides) {
            const q = base + j * (sides + 1) + i
            index.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1)
          }
        }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(data, 3))
    g.setAttribute(
      'normal',
      new T.Float32BufferAttribute(
        data.map(() => 0.5),
        3,
      ),
    )
    g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    g.setIndex(index)
    g.boundingSphere = new T.Sphere(new T.Vector3(), 0.9)
    const pose = { value: new T.Vector4(0, 0, 0, 0) },
      m = r.material({ rough: 0.42 }),
      before = m.onBeforeCompile
    m.customProgramCacheKey = () => 'octopus-arms'
    m.onBeforeCompile = (s, q) => {
      before.call(m, s, q)
      s.uniforms.pose = pose
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec4 pose; // time, stretch, spread on the ground, curl
          vec3 arm(float a, float u){
            float reach = u * .46, wave = sin(pose.x * 2.2 - u * 5. + a * 3.) * u;
            vec3 open = vec3(sin(a) * (.03 + reach * .85), -.02 - .05 * sin(u * 3.1) + .03 * u * u + max(0., wave) * .05, -cos(a) * (.03 + reach * .85));
            open += vec3(cos(a), 0., sin(a)) * (sin(u * 5. + a * 2. + pose.x * .9) * .07 * u);
            float pulse = .5 + .5 * sin(pose.x * 5.);
            vec3 jet = vec3(sin(a) * (.03 + .1 * sin(u * 2.6) * (1.1 - pose.y * pulse * .75)), -.002 - cos(a) * (.024 + .08 * sin(u * 2.6) * (1.1 - pose.y * pulse * .75)), -.04 - u * .5);
            jet += vec3(sin(pose.x * 3. - u * 6. + a), cos(pose.x * 2.6 - u * 6. + a), 0.) * .03 * u;
            jet.z = -jet.z * -1.;
            return mix(jet, open, pose.z);
          }`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `
          vec3 c0 = arm(position.x, position.y), c1 = arm(position.x, position.y + .03);
          vec3 along = normalize(c1 - c0), sideways = normalize(cross(along, vec3(.02, 1., .03))), above = cross(sideways, along);
          vec3 objectNormal = sideways * sin(position.z) + above * cos(position.z);`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = c0 + objectNormal * (.034 * pow(1. - position.y, .8) * (.25 + .75 * smoothstep(0., .1, position.y)) + .004);`,
        )
        // The arm geometry stores angles instead of xyz. Unwrap each arm in body-length units.
        .replace(
          'vSkin = position;',
          `vSkin = vec3(
            vec2(cos(position.x), sin(position.x)) * .08 +
            vec2(cos(position.z), sin(position.z)) * (.034 * (1. - position.y) + .004),
            position.y * .46
          );`,
        )
    }
    const arms = r.mesh(r.tilt, g, m)
    arms.customDepthMaterial = undefined as never
    arms.castShadow = false
    return (p) => {
      const jet = p.speed > 1.1 && !p.land ? 1 : 0
      pose.value.x += p.dt * (0.7 + Math.min(3, p.speed) * 0.55)
      pose.value.y += (jet - pose.value.y) * Math.min(1, p.dt * 4)
      pose.value.z += (1 - jet - pose.value.z) * Math.min(1, p.dt * 5)
      // It travels mantle first: the whole animal turns around while jetting.
      const back = 1 - pose.value.z
      r.tilt.children.forEach((o) => (o.rotation.y = Math.PI * back))
      const pulse = Math.sin(pose.value.x * 5)
      head.scale.set(
        1 - pulse * 0.05 * back,
        1 - pulse * 0.05 * back + Math.sin(p.t * 1.6) * 0.02,
        1 + pulse * 0.07 * back,
      )
      head.rotation.x = -0.35 * pose.value.z
      head.position.y = 0.03 + Math.sin(p.t * 1.6) * 0.008
      r.flex.bend.w = p.flash
    }
  },
  ray(r) {
    // One sheet from wing tip to wing tip. The stroke travels outward and backward.
    const nx = 48,
      nz = 30,
      pos: number[] = [],
      tint: number[] = [],
      index: number[] = [],
      c = new T.Color()
    const lead = (u: number) => -0.4 + 0.42 * u ** 1.5 + 0.018 * Math.cos(u * 9),
      trail = (u: number) => 0.2 - 0.3 * Math.sin(Math.min(1, u) * 1.9) ** 1.4 * 0.62 + 0.02 * u
    for (const up of [1, -1])
      for (let j = 0; j <= nz; j++)
        for (let i = 0; i <= nx; i++) {
          const x = (i / nx) * 2 - 1,
            u = Math.abs(x),
            v = j / nz,
            a = lead(u),
            b = Math.max(a + 0.004, trail(u)),
            hump = Math.exp(-((u / 0.26) ** 2)) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)) ** 0.8
          const thick = (0.012 * (1 - u) + 0.085 * hump) * Math.min(1, Math.sin(Math.PI * clamp(v, 0, 1)) * 3)
          pos.push(x * 0.52, up > 0 ? thick : -thick * 0.45, a + (b - a) * v)
          const spots = Math.sin(x * 31 + Math.sin(v * 9) * 2) * Math.sin(v * 27 + x * 6)
          c.setHex(
            up > 0
              ? spots > 0.52 && u > 0.12
                ? 0x9fdcff
                : blend(0x2f4f74, 0x1b2f4c, u + v * 0.2)
              : blend(0xf6f1e6, 0xc9d3da, u),
          )
          tint.push(c.r, c.g, c.b)
          if (i < nx && j < nz) {
            const q = (up > 0 ? 0 : (nx + 1) * (nz + 1)) + j * (nx + 1) + i
            if (up > 0) index.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2)
            else index.push(q, q + 1, q + nx + 1, q + 1, q + nx + 2, q + nx + 1)
          }
        }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    g.boundingSphere = new T.Sphere(new T.Vector3(), 0.8)
    const flap = { value: new T.Vector4(0, 0, 0, 0) },
      m = r.material({ rough: 0.36 }),
      before = m.onBeforeCompile
    m.customProgramCacheKey = () => 'ray-wings' + (m.transparent ? 't' : '')
    m.onBeforeCompile = (s, q) => {
      before.call(m, s, q)
      s.uniforms.flap = flap
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec4 flap;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        { float u = abs(position.x) / .52; transformed.y += sin(flap.x - u * 1.7 - position.z * 2.6) * flap.y * u * u + flap.z * u * u;
          transformed.x *= 1. - flap.y * .3 * u * abs(sin(flap.x - u)); }`,
        )
    }
    r.mesh(r.tilt, g, m)
    const f = new Forge()
    f.shape(
      tube(
        [
          [0, 0.012, 0.14],
          [0, 0.014, 0.3],
          [0, 0.006, 0.48],
          [0, 0, 0.64],
        ],
        0.02,
        0.003,
        (s) => (s > 0 ? 0x1b2f4c : 0x8a97a5),
        8,
        16,
      ),
    )
    f.shape(
      fin(
        [
          [0, -0.01, 0.02, 0.012],
          [0.03, 0.012, 0.03, 0.006],
          [0.05, 0.03, 0.036, 0.002],
        ],
        0xf2e5c4,
      ),
      [0, 0.012, 0.27],
      [1, 1, 1],
      [0.9, 0, 0],
    )
    f.eyes(0.075, 0.074, -0.245, 0.017, 0xf6d27a)
    r.mesh(r.tilt, f.build(), r.material({ wave: { k: 4, a: 0, b: -0.06, c: 0.11 }, rough: 0.4 }))
    return (p) => {
      swim(r, p, 4, 0.5, 0.2)
      if (p.dash) r.flex.bend.y = 3.2
      flap.value.x += p.dt * (p.rest || p.speed < 0.2 ? 1.2 : 2.6 + p.speed * 1.4 + (p.run ? 2 : 0))
      const want = p.rest ? 0.012 : 0.05 + Math.min(0.16, p.speed * 0.07)
      flap.value.y += (want - flap.value.y) * Math.min(1, p.dt * 4)
      flap.value.z += ((p.rest ? -0.02 : p.climb * 0.08) - flap.value.z) * Math.min(1, p.dt * 3)
    }
  },
  penguin(r) {
    // Upright on land, a torpedo in the water: the caller pitches the whole body.
    const body = r.joint(r.tilt, [0, 0, 0]),
      f = new Forge(),
      coat = (s: number, u: number, a = 0) => {
        const side = Math.abs(Math.sin(a))
        return s < -0.05 - side * 0.1
          ? u < 0.32
            ? blend(0xffc45e, 0xfdfbf4, u * 3.4)
            : 0xfdfbf4
          : blend(0x2a3140, 0x3d4a60, s)
      }
    f.shape(
      loft(
        [
          [-0.27, 0.05, 0.05, 0.05],
          [-0.23, 0.08, 0.082, 0.086],
          [-0.1, 0.13, 0.125, 0.14, -0.005],
          [0.1, 0.165, 0.15, 0.185, -0.012],
          [0.28, 0.135, 0.13, 0.15, -0.005],
          [0.4, 0.06, 0.06, 0.055],
          [0.44, 0.008, 0.008, 0.008],
        ],
        coat,
        48,
        26,
      ),
    )
    f.shape(
      fin(
        [
          [0, -0.03, 0.03, 0.05],
          [0.06, -0.02, 0.02, 0.02],
          [0.09, 0, 0.004, 0.004],
        ],
        0x20242e,
      ),
      [0, 0, 0.42],
      [1, 1, 1],
      [1.57, 0, 0],
    )
    r.mesh(body, f.build(), r.material({ rough: 0.4 }))
    const head = r.joint(body, [0, 0, -0.25]),
      h = new Forge()
    h.shape(
      loft(
        [
          [-0.15, 0.012, 0.012, 0.012, 0.01],
          [-0.125, 0.055, 0.06, 0.055, 0.01],
          [-0.06, 0.088, 0.092, 0.085, 0.01],
          [0, 0.084, 0.086, 0.086],
          [0.05, 0.072, 0.07, 0.07],
          [0.085, 0.045, 0.043, 0.043],
          [0.1, 0.002, 0.002, 0.002],
        ],
        (s, u, a) => (s < 0.4 && Math.abs(Math.sin(a)) > 0.6 && u > 0.34 && u < 0.72 ? 0xffb52e : 0x20242e),
        36,
        40,
      ),
    )
    h.eyes(0.066, 0.034, -0.09, 0.0165, 0x7a3c20)
    r.mesh(head, h.build(), r.material({ rough: 0.4 }))
    const bill = mouthed(
      r,
      new Form([
        [-0.258, 0.001, 0.002, 0.003, -0.01],
        [-0.245, 0.007, 0.009, 0.009, -0.003],
        [-0.2, 0.014, 0.018, 0.014, 0.002],
        [-0.14, 0.025, 0.029, 0.023, 0.004],
        [-0.09, 0.03, 0.032, 0.026, 0.004],
      ]),
      (s, v) => (s < -0.05 && v < 0.35 ? 0xff8a3c : 0x24242c),
      { from: -0.257, to: -0.118, lip: -0.1, flesh: 0xe28b7a },
      { rough: 0.35 },
      { on: head, rows: 16, sides: 16, open: 0.55 },
    )
    const wing = [1, -1].map((s) => {
      const j = r.joint(body, [s * 0.125, 0.02, -0.12])
      r.mesh(
        j,
        new Forge()
          .shape(
            fin(
              [
                [0, -0.045, 0.06, 0.028],
                [0.12, -0.04, 0.075, 0.02],
                [0.24, 0, 0.07, 0.012],
                [0.3, 0.04, 0.06, 0.003],
              ],
              (c, u) => (c > 0.75 || u > 0.95 ? 0xf2f2ee : 0x2a3140),
            ),
            [0, 0, 0],
            [1, 1, 1],
            [0, 0, (-s * Math.PI) / 2],
          )
          .build(),
        r.material({ side: T.DoubleSide, rough: 0.42 }),
      )
      return j
    })
    const feet = [1, -1].map((s) => {
      const j = r.joint(body, [s * 0.07, -0.06, 0.38]),
        q = new Forge()
      q.add('ball', 0xff8f3a, [0, -0.045, 0.05], [0.09, 0.15, 0.035])
      for (const k of [-1, 0, 1]) q.add('ball', 0xf37a24, [k * 0.026, -0.11, 0.048], [0.028, 0.06, 0.03])
      r.mesh(j, q.build(), r.material({ rough: 0.6 }))
      return j
    })
    let k = 0
    return (p) => {
      const slide = p.land && p.run && p.speed > 2,
        up = p.land && !slide
      k += p.dt * (up ? 9 * Math.min(1.4, p.speed + 0.1) : 5 + p.speed * 1.4)
      body.rotation.x += ((up ? 1.42 : 0) - body.rotation.x) * Math.min(1, p.dt * 9)
      body.rotation.y = up ? Math.sin(k) * 0.14 : 0
      head.rotation.x += ((up ? -1.3 : 0) - head.rotation.x) * Math.min(1, p.dt * 9)
      head.rotation.y = -p.turn * 0.4 + (up ? Math.sin(p.t * 0.8) * 0.3 : 0)
      body.rotation.z = up ? 0 : -p.turn * 0.4
      bill(p)
      body.position.y +=
        ((up ? 0.2 + Math.abs(Math.sin(k)) * 0.018 : slide ? -0.03 : 0) - body.position.y) *
        Math.min(1, p.dt * 12)
      wing.forEach((j, i) => {
        const s = i ? -1 : 1
        if (up) {
          j.rotation.set(0, -s * 1.25 + s * Math.sin(k) * 0.12, s * (0.1 + Math.sin(p.t * 1.3) * 0.04))
        } else
          j.rotation.set(
            0,
            -s * (p.dash || slide ? 1.25 : 0.45),
            s * (p.dash || slide ? 0 : Math.sin(k) * 0.7),
          )
      })
      feet.forEach(
        (j, i) =>
          (j.rotation.x = up
            ? Math.max(0, Math.sin(k + i * Math.PI)) * 0.35 * Math.min(1, p.speed * 2)
            : 1.45),
      )
    }
  },
  gull(r) {
    const body = r.joint(r.tilt, [0, 0, 0]),
      f = new Forge()
    f.shape(
      loft(
        [
          [-0.4, 0.03, 0.03, 0.03, 0.05],
          [-0.36, 0.062, 0.064, 0.06, 0.052],
          [-0.3, 0.07, 0.072, 0.07, 0.046],
          [-0.21, 0.068, 0.07, 0.08, 0.02],
          [-0.06, 0.112, 0.1, 0.12, 0],
          [0.1, 0.105, 0.09, 0.11],
          [0.24, 0.06, 0.05, 0.05, 0.012],
          [0.33, 0.034, 0.02, 0.016, 0.02],
        ],
        (s, u) => (u > 0.36 && s > 0.35 ? 0xaab8c4 : 0xffffff),
        40,
        22,
      ),
    )
    f.shape(
      fin(
        [
          [-0.11, 0.1, 0.2, 0.003],
          [-0.05, 0.02, 0.21, 0.012],
          [0, -0.02, 0.2, 0.016],
          [0.05, 0.02, 0.21, 0.012],
          [0.11, 0.1, 0.2, 0.003],
        ],
        0xffffff,
      ),
      [0, 0.014, 0.28],
      [1, 1, 1],
      [0, 0, Math.PI / 2],
    )
    f.eyes(0.055, 0.078, -0.365, 0.0125, 0xffd95e)
    r.mesh(body, f.build(), r.material({ rough: 0.62 }))
    const bill = mouthed(
      r,
      new Form([
        [-0.505, 0.001, 0.002, 0.004, 0.03],
        [-0.497, 0.006, 0.01, 0.012, 0.036],
        [-0.465, 0.012, 0.015, 0.016, 0.044],
        [-0.42, 0.017, 0.019, 0.017, 0.049],
        [-0.37, 0.025, 0.026, 0.022, 0.05],
      ]),
      (s, v) => (s < -0.25 && v > 0.012 && v < 0.05 ? 0xe2452c : 0xffc83a),
      { from: -0.504, to: -0.39, lip: -0.15, flesh: 0xe07a5a },
      { rough: 0.35 },
      { on: body, rows: 16, sides: 16, open: 0.75 },
    )
    const wing = [1, -1].map((s) => {
      const a = r.joint(body, [s * 0.075, 0.055, -0.08]),
        b = r.joint(a, [s * 0.32, 0, 0])
      const plume = (u: number) => (u > 0.72 ? 0x20242c : 0xaab8c4)
      r.mesh(
        a,
        new Forge()
          .shape(
            fin(
              [
                [0, -0.1, 0.13, 0.03],
                [0.16, -0.13, 0.12, 0.026],
                [0.33, -0.12, 0.1, 0.018],
              ],
              (c) => (c < -0.55 ? 0xffffff : 0xaab8c4),
            ),
            [0, 0, 0],
            [1, 1, 1],
            [0, 0, (-s * Math.PI) / 2],
          )
          .build(),
        r.material({ side: T.DoubleSide, rough: 0.65 }),
      )
      r.mesh(
        b,
        new Forge()
          .shape(
            fin(
              [
                [-0.02, -0.12, 0.1, 0.018],
                [0.16, -0.08, 0.1, 0.014],
                [0.34, 0, 0.1, 0.008],
                [0.46, 0.09, 0.12, 0.002],
              ],
              (c, u) => (c < -0.7 && u < 0.7 ? 0xffffff : plume(u)),
            ),
            [0, 0, 0],
            [1, 1, 1],
            [0, 0, (-s * Math.PI) / 2],
          )
          .build(),
        r.material({ side: T.DoubleSide, rough: 0.65 }),
      )
      return { a, b, s }
    })
    const feet = [1, -1].map((s) => {
      const j = r.joint(body, [s * 0.045, -0.09, 0.06]),
        q = new Forge()
      q.add('pole', 0xffa62e, [0, -0.06, 0], [0.012, 0.13, 0.012])
      q.shape(
        fin(
          [
            [0, -0.012, 0.012, 0.01],
            [0.04, -0.03, 0.03, 0.008],
            [0.07, -0.035, 0.035, 0.004],
          ],
          0xffa62e,
        ),
        [0, -0.122, 0.015],
        [1, 1, 1],
        [-Math.PI / 2, 0, Math.PI / 2],
      )
      r.mesh(j, q.build(), r.material())
      return j
    })
    let k = 0,
      fold = 0
    return (p) => {
      const down = p.land || !p.air
      fold += ((down ? 1 : p.dash ? 0.55 : 0) - fold) * Math.min(1, p.dt * 8)
      const beat = p.climb < -0.25 && !p.run ? 0.12 : p.run ? 1 : 0.55
      k += p.dt * (p.run ? 13 : 7.5)
      for (const { a, b, s } of wing) {
        const w = Math.sin(k) * beat * (1 - fold)
        a.rotation.set(0, -s * fold * 1.35, s * (w * 0.75 + 0.1 * (1 - fold)))
        b.rotation.set(
          0,
          -s * fold * 0.5,
          s * (Math.sin(k - 0.9) * beat * 0.6 * (1 - fold) - 0.12 * (1 - fold)),
        )
        b.scale.setScalar(1 - fold * 0.25)
      }
      body.position.y = down
        ? (p.land ? 0.06 : 0.02) + Math.abs(Math.sin(p.t * 6)) * 0.012 * Math.min(1, p.speed)
        : -Math.cos(k) * 0.03 * beat
      feet.forEach(
        (j, i) =>
          (j.rotation.x = p.land ? Math.sin(p.t * 9 + i * Math.PI) * 0.6 * Math.min(1, p.speed) : 1.4),
      )
      body.rotation.x = p.bite * -0.3
      bill(p)
    }
  },
}
export function beast(w: World, parent: Root, kind: Kind): Beast {
  const root = w.group(parent),
    tilt = w.group(root),
    shape = { bend: new T.Vector4(0, 0, 0, 0), head: new T.Vector2(0, 0) },
    riders: { o: Root; at: Vec }[] = [],
    coat = { value: new T.Vector4(0, 0, 0, 0) },
    ghost = { value: 0 },
    owned: { dispose: () => void }[] = [],
    list: T.MeshStandardMaterial[] = []
  const bones: T.Bone[] = []
  let current = 0,
    skeleton: T.Skeleton | undefined
  tilt.rotation.order = 'YXZ'
  const cache = new Map<string, T.MeshStandardMaterial>()
  const r: Rig = {
    w,
    tilt,
    flex: shape,
    ghost,
    hold(at) {
      const o = w.group(tilt, ...at)
      riders.push({ o, at })
      return o
    },
    material: (o = {}) => {
      const key = JSON.stringify(o)
      let m = cache.get(key)
      if (!m || kind === 'octopus' || kind === 'ray') {
        m = skin({
          ...o,
          coat: kind === 'human' ? undefined : coat,
          flex: shape,
          ghost: species[kind].ability === 'camo' ? ghost : undefined,
        })
        cache.set(key, m)
        owned.push(m)
        list.push(m)
      }
      return m
    },
    mesh: (p, g, m) => {
      const o = new T.Mesh(g, m)
      o.castShadow = o.receiveShadow = true
      // Bodies bend in the shader, so give the culling sphere some slack.
      g.computeBoundingSphere()
      g.boundingSphere!.radius *= 1.6
      p.add(o)
      owned.push(g)
      return o
    },
    joint: (p, at) => w.group(p, ...at),
    bone(p, rest) {
      const b = new T.Bone(),
        from = (p.userData.rest as Vec) ?? [0, 0, 0]
      b.position.set(rest[0] - from[0], rest[1] - from[1], rest[2] - from[2])
      b.userData.rest = rest
      p.add(b)
      bones.push(b)
      return b
    },
    // The geometry is shared by every animal of a species, so it outlives this one.
    skinned(g, m) {
      const o = new T.SkinnedMesh(g, m)
      skeleton ??= new T.Skeleton(
        bones,
        bones.map((b) => new T.Matrix4().makeTranslation(...(b.userData.rest as Vec)).invert()),
      )
      o.bind(skeleton, new T.Matrix4())
      o.boundingSphere = new T.Sphere(new T.Vector3(), 0.95)
      o.castShadow = o.receiveShadow = true
      tilt.add(o)
      return o
    },
  }
  const act = makers[kind](r)
  // Jaws and fins follow the bend of the body at their own root.
  const ride = (wave: Wave) => {
    for (const { o, at } of riders) {
      const [x, y] = flex(shape, wave, at[2]),
        [x1, y1] = flex(shape, wave, at[2] + 0.02)
      o.position.set(at[0] + x, at[1] + y, at[2])
      o.rotation.set(-Math.atan2(y1 - y, 0.02), Math.atan2(x1 - x, 0.02), 0)
    }
  }
  return {
    root,
    tilt,
    paint(id) {
      if (current === id) return
      current = id
      if (id === paleSpots) coat.value.set(0, 0, 0, 4)
      else {
        const tint = id % pigments.length
        const color = new T.Color(tint ? pigments[tint][1] : '#000000')
        coat.value.set(color.r, color.g, color.b, Math.floor(id / pigments.length))
      }
    },
    act(p) {
      ghost.value = p.ghost
      for (const m of list) m.depthWrite = p.ghost < 0.5
      act(p)
      if (r.wave) ride(r.wave)
    },
    dispose() {
      owned.forEach((o) => o.dispose())
      skeleton?.dispose()
      root.removeFromParent()
    },
  }
}
// Building a body takes a few milliseconds, so animals that leave the view wait here for the next one.
export class Zoo {
  private idle = new Map<Kind, Beast[]>()
  constructor(readonly w: World) {}
  take(kind: Kind) {
    const b = this.idle.get(kind)?.pop() ?? beast(this.w, this.w.scene, kind)
    b.tilt.scale.set(1, 1, 1)
    b.root.visible = true
    return b
  }
  give(kind: Kind, b: Beast) {
    const list = this.idle.get(kind) ?? []
    if (list.length >= 5) return b.dispose()
    b.root.visible = false
    list.push(b)
    this.idle.set(kind, list)
  }
}
