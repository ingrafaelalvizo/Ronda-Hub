// Models of every toy. Drawn facing +x where direction matters, around the simulated center.
import * as T from 'three'
import type { Root, World } from '../common/stage'
import { target } from './norbert'

type Shape = Parameters<World['part']>[8]
type Finish = Parameters<World['part']>[9]
const gloss = { rough: 0.25 },
  steel = { metal: 0.85, rough: 0.3 },
  brass = { metal: 0.9, rough: 0.22 }
let disc: T.Texture | undefined
const extrude = (pts: [number, number][], depth: number, bevel = 0.03) => {
  const s = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y)))
  const g = new T.ExtrudeGeometry(s, {
    depth,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 10,
  })
  g.translate(0, 0, -depth / 2)
  return g
}
function kit(w: World, g: Root) {
  const part = (
    c: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    k: Shape = 'box',
    f?: Finish,
  ) => w.part(g, c, x, y, z, sx, sy, sz, k, f)
  // Lying cylinder along x.
  const rod = (c: number, x: number, y: number, r: number, l: number, f?: Finish, z = 0) => {
    const m = part(c, x, y, z, r * 2, l, r * 2, 'tube', f)
    m.rotation.z = Math.PI / 2
    return m
  }
  const mesh = (q: T.BufferGeometry, c: number, x = 0, y = 0, z = 0, f?: Finish) => {
    const m = w.mesh(g, q, c, f)
    m.position.set(x, y, z)
    return m
  }
  return { part, rod, mesh }
}
export const balloons = [0xff4f6d, 0xffc62f, 0x3b9bff, 0x54d98a, 0xb06bff]

// `n` picks a variation, for example the color of a balloon.
export function toy(w: World, g: Root, kind: string, n = 0) {
  const { part, rod, mesh } = kit(w, g)
  switch (kind) {
    case 'salmon': {
      const body = mesh(
        extrude(
          [
            [-0.72, 0],
            [-0.45, 0.2],
            [0, 0.27],
            [0.45, 0.17],
            [0.76, 0.02],
            [0.45, -0.16],
            [0, -0.24],
            [-0.45, -0.15],
          ],
          0.16,
          0.07,
        ),
        0xff8a6b,
        0,
        0,
        0,
        { rough: 0.3 },
      )
      body.castShadow = true
      mesh(
        extrude(
          [
            [-0.7, 0],
            [-0.98, 0.3],
            [-0.9, 0],
            [-0.98, -0.3],
          ],
          0.05,
        ),
        0xd85a4a,
        0.02,
        0,
        0,
        { rough: 0.35 },
      )
      mesh(
        extrude(
          [
            [-0.15, 0.24],
            [0, 0.45],
            [0.2, 0.24],
          ],
          0.04,
        ),
        0xd85a4a,
        0,
        0,
        0,
      )
      const shade = part(0x5f7f9a, -0.02, 0.13, 0, 1.15, 0.2, 0.33, 'orb', { rough: 0.25 })
      shade.castShadow = false
      for (const k of [-1, 1]) {
        part(0xffffff, 0.5, 0.06, k * 0.14, 0.13, 0.13, 0.08, 'orb', gloss)
        part(0x15151c, 0.52, 0.06, k * 0.18, 0.07, 0.07, 0.04, 'orb', gloss)
      }
      part(0xd85a4a, 0.02, -0.04, 0.18, 0.28, 0.13, 0.05, 'orb').rotation.z = -0.5
      break
    }
    case 'hammer':
      rod(0xf1c27d, 0, 0, 0.075, 1.5, { rough: 0.6 })
      rod(0x2b2733, -0.6, 0, 0.095, 0.42, { rough: 0.8 })
      part(0xff4358, 0.85, 0, 0, 0.66, 0.72, 0.66, 'tube', gloss)
      part(0xffd23f, 0.85, 0.44, 0, 0.74, 0.2, 0.74, 'tube', gloss)
      part(0xffd23f, 0.85, -0.44, 0, 0.74, 0.2, 0.74, 'tube', gloss)
      for (const y of [-0.16, 0, 0.16]) part(0xc22740, 0.85, y, 0, 0.72, 0.05, 0.72, 'tube', gloss)
      break
    case 'tomato':
      part(0xe23a2b, 0, -0.01, 0, 0.5, 0.44, 0.5, 'orb', { rough: 0.18 })
      for (let i = 0; i < 5; i++)
        part(
          0x3f9a3b,
          Math.cos(i * 1.257) * 0.1,
          0.2,
          Math.sin(i * 1.257) * 0.1,
          0.2,
          0.03,
          0.08,
          'orb',
        ).rotation.y = -i * 1.257
      part(0x3f9a3b, 0, 0.25, 0, 0.05, 0.12, 0.05, 'tube')
      break
    case 'bowling': {
      part(0x27205a, 0, 0, 0, 0.84, 0.84, 0.84, 'orb', { rough: 0.07 })
      for (const [x, y] of [
        [-0.1, 0.12],
        [0.1, 0.14],
        [0, -0.06],
      ])
        part(0x0a0818, x, y, 0.385, 0.1, 0.1, 0.05, 'orb')
      for (let i = 0; i < 6; i++)
        part(
          0x8b6bff,
          Math.sin(i * 2.1) * 0.3,
          Math.cos(i * 1.7) * 0.28,
          0.25,
          0.09,
          0.05,
          0.03,
          'orb',
          gloss,
        )
      break
    }
    case 'pie':
      mesh(new T.CylinderGeometry(0.4, 0.3, 0.15, 28), 0xc9ced8, 0, -0.07, 0, steel)
      mesh(new T.TorusGeometry(0.39, 0.05, 8, 30), 0xd99545, 0, 0.01, 0).rotation.x = Math.PI / 2
      for (let i = 0; i < 10; i++)
        part(
          0xfffaf0,
          Math.cos(i * 2.4) * 0.05 * i * 0.6,
          0.06 + (i % 3) * 0.02,
          Math.sin(i * 2.4) * 0.05 * i * 0.6,
          0.26,
          0.18,
          0.26,
          'orb',
          { rough: 0.6 },
        )
      part(0xe23a2b, 0, 0.2, 0, 0.13, 0.13, 0.13, 'orb', gloss)
      break
    case 'cactus':
      mesh(new T.CylinderGeometry(0.24, 0.18, 0.28, 24), 0xd9774a, 0, -0.32, 0, { rough: 0.9 })
      mesh(new T.CylinderGeometry(0.27, 0.27, 0.08, 24), 0xe88a59, 0, -0.18, 0, { rough: 0.9 })
      mesh(new T.CapsuleGeometry(0.17, 0.36, 8, 20), 0x3fa34d, 0, 0.12, 0, { rough: 0.7 })
      mesh(new T.CapsuleGeometry(0.075, 0.14, 6, 12), 0x3fa34d, 0.24, 0.16, 0)
      mesh(new T.CapsuleGeometry(0.07, 0.1, 6, 12), 0x3fa34d, -0.23, 0.04, 0)
      for (let i = 0; i < 20; i++) {
        const s = part(
          0xfff3c9,
          Math.cos(i * 2.4) * 0.19,
          -0.08 + (i / 20) * 0.5,
          Math.sin(i * 2.4) * 0.19,
          0.022,
          0.1,
          0.022,
          'cone',
        )
        s.rotation.set(Math.sin(i * 2.4) * 1.4, 0, -Math.cos(i * 2.4) * 1.4)
      }
      part(0xff6fa5, 0, 0.5, 0, 0.18, 0.12, 0.18, 'gem')
      break
    case 'bricks':
      part(0xb8492f, 0, 0, 0, 0.72, 0.34, 0.4, 'box', { rough: 0.95, detail: 0.9 })
      for (const x of [-0.2, 0, 0.2]) part(0x7c2c1b, x, 0.165, 0, 0.12, 0.03, 0.18)
      break
    case 'tennis': {
      part(0xcdf02f, 0, 0, 0, 0.34, 0.34, 0.34, 'orb', { rough: 0.95 })
      const a = mesh(new T.TorusGeometry(0.15, 0.014, 6, 24, 3.4), 0xffffff, 0.06, 0, 0.03)
      a.rotation.y = 0.9
      break
    }
    case 'plunger':
      rod(0xe0b070, -0.16, 0, 0.045, 0.72, { rough: 0.6 })
      mesh(new T.SphereGeometry(0.22, 24, 12, 0, 6.3, 0, 1.5), 0xd8342b, 0.2, 0, 0, {
        rough: 0.3,
      }).rotation.z = Math.PI / 2
      mesh(new T.TorusGeometry(0.21, 0.035, 8, 26), 0xb3241d, 0.22, 0, 0, { rough: 0.3 }).rotation.y =
        Math.PI / 2
      break
    case 'rocket':
      rod(0xf4f1ec, 0, 0, 0.13, 0.66, gloss)
      mesh(new T.ConeGeometry(0.14, 0.3, 20), 0xe8414f, 0.47, 0, 0, gloss).rotation.z = -Math.PI / 2
      rod(0xe8414f, 0.1, 0, 0.137, 0.08)
      for (let i = 0; i < 3; i++) {
        const f = part(
          0xe8414f,
          -0.3,
          Math.cos(i * 2.094) * 0.18,
          Math.sin(i * 2.094) * 0.18,
          0.22,
          0.2,
          0.03,
        )
        f.rotation.x = i * 2.094
      }
      rod(0x3a3d49, -0.36, 0, 0.1, 0.1, steel)
      break
    case 'bomb':
      part(0x22242e, 0, -0.02, 0, 0.78, 0.78, 0.78, 'orb', { rough: 0.16 })
      part(0x4a4e5e, 0, 0.38, 0, 0.24, 0.14, 0.24, 'tube', steel)
      mesh(
        new T.TubeGeometry(
          new T.CatmullRomCurve3([
            new T.Vector3(0, 0.42, 0),
            new T.Vector3(0.05, 0.58, 0),
            new T.Vector3(0.18, 0.64, 0),
          ]),
          8,
          0.025,
          6,
        ),
        0xe9d7ae,
      )
      // Skulls are for serious bombs. This one smiles.
      for (const x of [-0.12, 0.12]) part(0xffffff, x, 0.06, 0.345, 0.1, 0.14, 0.06, 'orb')
      mesh(new T.TorusGeometry(0.13, 0.02, 6, 18, Math.PI), 0xffffff, 0, -0.05, 0.37).rotation.z = Math.PI
      break
    case 'crackers':
      for (let i = 0; i < 6; i++) {
        const x = -0.34 + i * 0.136
        part([0xe8414f, 0xffb02e][i % 2], x, i % 2 ? -0.06 : 0.02, 0, 0.11, 0.3, 0.11, 'tube', gloss)
        part(0xffd23f, x, (i % 2 ? -0.06 : 0.02) + 0.16, 0, 0.12, 0.04, 0.12, 'tube', brass)
      }
      rod(0xe9d7ae, 0, 0.2, 0.02, 0.86)
      break
    case 'sticky':
      part(0xff5fa2, 0, 0, 0, 0.42, 0.34, 0.24, 'orb', { rough: 0.15 })
      part(0x2b2733, 0, 0, 0.1, 0.24, 0.24, 0.1, 'box')
      part(0xff2d3c, 0, 0, 0.16, 0.1, 0.1, 0.07, 'orb', { glow: 3 })
      break
    case 'mine':
      part(0x5f6b3c, 0, 0.1, 0, 1.15, 0.18, 1.15, 'tube', { rough: 0.8, detail: 0.7 })
      part(0x49532d, 0, 0.22, 0, 0.62, 0.12, 0.62, 'tube', { rough: 0.7 })
      part(0xff2d3c, 0, 0.31, 0, 0.2, 0.12, 0.2, 'orb', { glow: 2 })
      for (let i = 0; i < 6; i++)
        part(
          0xffd23f,
          Math.cos(i * 1.047) * 0.45,
          0.19,
          Math.sin(i * 1.047) * 0.45,
          0.16,
          0.03,
          0.07,
        ).rotation.y = -i * 1.047
      break
    case 'nuke': {
      mesh(
        new T.LatheGeometry(
          [
            [0, -1.15],
            [0.28, -1.02],
            [0.52, -0.66],
            [0.6, -0.2],
            [0.56, 0.3],
            [0.38, 0.75],
            [0.3, 0.9],
            [0, 0.9],
          ].map(([x, y]) => new T.Vector2(x, y)),
          36,
        ),
        0x7f9a52,
        0,
        0,
        0,
        { rough: 0.45, detail: 0.6 },
      )
      for (let i = 0; i < 4; i++) {
        const f = part(
          0x5d7439,
          Math.sin(i * 1.571) * 0.42,
          0.88,
          Math.cos(i * 1.571) * 0.42,
          0.06,
          0.55,
          0.5,
        )
        f.rotation.y = i * 1.571
      }
      const ring = mesh(new T.CylinderGeometry(0.68, 0.68, 0.2, 32, 1, true), 0x5d7439, 0, 1.06, 0)
      ;(ring.material as T.Material).side = T.DoubleSide
      part(0xffd23f, 0, -0.1, 0, 1.24, 0.16, 1.24, 'tube')
      for (const x of [-0.2, 0.2]) {
        part(0xffffff, x, -0.5, 0.48, 0.24, 0.28, 0.12, 'orb', gloss)
        part(0x14141c, x * 0.85, -0.54, 0.54, 0.1, 0.13, 0.06, 'orb', gloss)
      }
      mesh(
        extrude(
          [
            [-0.3, 0],
            [0.3, 0],
            [0.22, -0.13],
            [-0.22, -0.13],
          ],
          0.04,
          0.01,
        ),
        0xffffff,
        0,
        -0.74,
        0.44,
      ).rotation.x = 0.55
      break
    }
    case 'cloud': {
      for (const [x, y, s] of [
        [-0.9, 0, 0.9],
        [-0.35, 0.28, 1.15],
        [0.35, 0.2, 1.2],
        [0.95, 0, 0.85],
        [0, -0.12, 1.3],
        [0.55, -0.15, 0.9],
        [-0.55, -0.15, 0.9],
      ])
        part(0x6b7488, x, y, 0, s, s * 0.78, s * 0.8, 'orb', { rough: 1 })
      for (const x of [-0.25, 0.25]) {
        part(0xffffff, x, 0, 0.5, 0.17, 0.2, 0.1, 'orb')
        part(0x14141c, x, -0.02, 0.56, 0.08, 0.1, 0.05, 'orb')
        part(0x3a4152, x, 0.17, 0.53, 0.24, 0.06, 0.06).rotation.z = x > 0 ? 0.45 : -0.45
      }
      break
    }
    case 'anvil': {
      const m = { metal: 0.75, rough: 0.42, detail: 0.8 }
      mesh(
        extrude(
          [
            [-0.95, 0.56],
            [0.75, 0.6],
            [0.75, 0.24],
            [0.36, 0.14],
            [0.24, -0.16],
            [0.46, -0.5],
            [-0.46, -0.5],
            [-0.24, -0.16],
            [-0.36, 0.14],
            [-0.6, 0.28],
          ],
          0.55,
          0.05,
        ),
        0x59606f,
        0,
        0,
        0,
        m,
      )
      const label = mesh(new T.PlaneGeometry(0.6, 0.24), 0xffffff, 0.1, 0.4, 0.33)
      label.material = words('1 TON', '#e9edf6')
      label.castShadow = false
      break
    }
    case 'pad': {
      part(0x2b2f3c, 0, 0.06, 0, 2, 0.12, 1.3)
      const top = w.group(g, 0, 0.3, 0)
      w.part(top, 0xff4358, 0, 0, 0, 1.84, 0.12, 1.14, 'box', gloss)
      for (const x of [-0.45, 0, 0.45]) {
        const a = w.mesh(
          top,
          extrude(
            [
              [-0.16, -0.14],
              [0, 0.1],
              [0.16, -0.14],
              [0, -0.04],
            ],
            0.02,
            0.01,
          ),
          0xffffff,
        )
        a.position.set(x, 0.07, 0)
        a.rotation.x = -Math.PI / 2
      }
      const coils = w.group(g, 0, 0.18, 0)
      for (const x of [-0.6, 0.6])
        for (let i = 0; i < 4; i++)
          w.mesh(coils, new T.TorusGeometry(0.16, 0.03, 6, 16), 0xc9ced8, steel).position.set(
            x,
            -0.06 + i * 0.05,
            0.3,
          )
      coils.children.forEach((c) => (c.rotation.x = Math.PI / 2))
      g.userData.top = top
      g.userData.coils = coils
      break
    }
    case 'trap': {
      part(0xd9a762, 0, 0.1, 0, 2.5, 0.2, 1.5, 'box', { rough: 0.8, detail: 0.8 })
      const arm = w.group(g, 0, 0.24, 0)
      const wire = w.mesh(arm, new T.TorusGeometry(0.62, 0.05, 8, 24, Math.PI), 0xc9ced8, steel)
      wire.rotation.set(Math.PI / 2, 0, -Math.PI / 2)
      w.part(arm, 0xc9ced8, 0.55, 0, 0.62, 0.1, 0.1, 0.1, 'orb', steel)
      for (const z of [-0.5, 0, 0.5])
        rod(0x9aa2b1, 0, 0.26, 0.09, 0.3, steel, z).rotation.set(Math.PI / 2, 0, 0)
      const cheese = mesh(
        extrude(
          [
            [0, 0],
            [0.5, 0.06],
            [0, 0.34],
          ],
          0.3,
        ),
        0xffc933,
        -0.9,
        0.22,
        0,
        { rough: 0.5 },
      )
      cheese.rotation.y = 0.3
      g.userData.arm = arm
      break
    }
    case 'spinner':
      rod(0xff4358, 0, 0, 0.21, 3.5, { rough: 0.35 })
      for (const k of [-1, 1]) {
        for (const x of [0.5, 1, 1.5]) rod(0xffffff, x * k, 0, 0.217, 0.22)
        part(0xffd23f, 1.72 * k, 0, 0, 0.52, 0.52, 0.52, 'orb', gloss)
      }
      part(0x3a3d49, 0, 0, 0, 0.6, 0.6, 0.62, 'orb', steel)
      break
    case 'press': {
      part(0x596072, 0, 0, 0, 3.4, 1.1, 2.2, 'box', { metal: 0.6, rough: 0.4, detail: 0.6, bevel: 0.07 })
      for (let i = -3; i <= 3; i++) part(i % 2 ? 0x22222a : 0xffd23f, i * 0.486, -0.58, 0, 0.486, 0.24, 2.24)
      for (const x of [-0.9, 0.9]) part(0xc9ced8, x, 4.6, 0, 0.42, 8.4, 0.42, 'tube', steel)
      const label = mesh(new T.PlaneGeometry(2.2, 0.55), 0xffffff, 0, 0.1, 1.12)
      label.material = words('MIND YOUR HEAD', '#ffd23f')
      label.castShadow = false
      break
    }
    case 'piano': {
      const black = { rough: 0.12 }
      part(0x17151d, 0, 0.28, -0.1, 3.3, 0.95, 1.5, 'box', black)
      part(0x17151d, 0, -0.22, 0.25, 3.3, 0.22, 1.5, 'box', black)
      const lid = part(0x17151d, 0, 0.95, -0.55, 3.2, 0.07, 1.2, 'box', black)
      lid.rotation.x = 0.6
      for (let i = 0; i < 22; i++)
        part(0xfffaf0, -1.48 + i * 0.141, -0.06, 0.78, 0.128, 0.08, 0.42, 'box', { rough: 0.3, bevel: 0.01 })
      for (let i = 0; i < 21; i++)
        if (![2, 6, 9, 13, 16, 20].includes(i)) part(0x14141c, -1.41 + i * 0.141, 0, 0.7, 0.07, 0.08, 0.26)
      for (const x of [-1.4, 1.4]) part(0x17151d, x, -0.85, 0.3, 0.2, 1.1, 0.2, 'tube', black)
      part(0xffc933, 0, 0.35, 0.67, 0.8, 0.12, 0.03, 'box', brass)
      break
    }
    case 'banana':
      for (const a of [0.15, 1.2, -1, Math.PI]) {
        const q = mesh(
          extrude(
            [
              [0, -0.06],
              [0.3, -0.08],
              [0.46, -0.03],
              [0.3, 0.07],
              [0, 0.08],
            ],
            0.1,
            0.03,
          ),
          0xffd93b,
          0,
          0,
          0,
          { rough: 0.5 },
        )
        q.rotation.y = a + 0.4
        q.rotation.z = -0.12
      }
      part(0xffe88a, 0, 0.13, 0, 0.13, 0.26, 0.13, 'tube')
      part(0x6a4b1c, 0, 0.27, 0, 0.07, 0.08, 0.07, 'tube')
      break
    case 'duck':
      part(0xffd21f, 0, -0.08, 0, 0.78, 0.5, 0.58, 'orb', gloss)
      part(0xffd21f, 0.16, 0.24, 0, 0.42, 0.42, 0.42, 'orb', gloss)
      part(0xffd21f, -0.38, 0.08, 0, 0.24, 0.24, 0.3, 'orb', gloss).rotation.z = 0.6
      part(0xff8a1f, 0.4, 0.2, 0, 0.2, 0.09, 0.2, 'orb', gloss)
      for (const k of [-1, 1]) {
        part(0x15151c, 0.27, 0.31, k * 0.15, 0.08, 0.1, 0.07, 'orb', gloss)
        part(0xf3bd0e, -0.04, -0.03, k * 0.25, 0.36, 0.22, 0.14, 'orb', gloss)
      }
      break
    case 'balloon': {
      const c = balloons[n % 5]
      mesh(
        new T.LatheGeometry(
          [
            [0, -0.5],
            [0.1, -0.44],
            [0.32, -0.18],
            [0.43, 0.12],
            [0.36, 0.38],
            [0.2, 0.5],
            [0, 0.54],
          ].map(([x, y]) => new T.Vector2(x, y)),
          28,
        ),
        c,
        0,
        0,
        0,
        { rough: 0.1 },
      )
      part(c, 0, -0.52, 0, 0.12, 0.08, 0.12, 'cone')
      part(0xffffff, -0.15, 0.22, 0.28, 0.1, 0.18, 0.05, 'orb').castShadow = false
      break
    }
    case 'goat': {
      const wool = 0xf3ede2
      for (const [x, y, s] of [
        [-0.5, 0.15, 0.85],
        [0, 0.2, 0.95],
        [0.45, 0.16, 0.85],
        [-0.2, -0.05, 0.9],
        [0.25, -0.05, 0.9],
      ])
        part(wool, x, y, 0, s, s * 0.86, s, 'orb', { rough: 1, detail: 0.8 })
      const legs: T.Object3D[] = []
      for (const [x, z] of [
        [-0.55, 0.22],
        [-0.45, -0.22],
        [0.5, 0.22],
        [0.6, -0.22],
      ]) {
        const l = w.group(g, x, -0.1, z)
        w.part(l, 0xd9cfbd, 0, -0.18, 0, 0.17, 0.44, 0.17, 'tube')
        w.part(l, 0x3a3038, 0, -0.38, 0, 0.19, 0.12, 0.19, 'tube')
        legs.push(l)
      }
      part(wool, 0.98, 0.58, 0, 0.58, 0.5, 0.46, 'orb', { rough: 1 })
      part(0xe3c9b4, 1.24, 0.47, 0, 0.36, 0.3, 0.34, 'orb')
      for (const k of [-1, 1]) {
        part(0xffe14d, 1.14, 0.68, k * 0.17, 0.13, 0.13, 0.1, 'orb', gloss)
        part(0x14141c, 1.18, 0.68, k * 0.205, 0.09, 0.03, 0.06, 'orb')
        part(0x3a3038, 1.14, 0.78, k * 0.18, 0.2, 0.05, 0.06).rotation.z = -0.5
        const horn = mesh(new T.TorusGeometry(0.22, 0.065, 8, 16, 2.6), 0x8a6a4a, 0.84, 0.82, k * 0.16, {
          rough: 0.6,
        })
        horn.rotation.set(k * 0.3, 0, 0.5)
        part(wool, 0.84, 0.6, k * 0.3, 0.24, 0.1, 0.2, 'orb').rotation.x = k * 0.5
      }
      part(wool, 1.16, 0.28, 0, 0.14, 0.26, 0.12, 'cone').rotation.z = Math.PI
      part(wool, -0.92, 0.38, 0, 0.26, 0.2, 0.2, 'orb')
      g.userData.legs = legs
      break
    }
    case 'cookie':
      part(0xd9953f, 0, 0, 0, 0.56, 0.56, 0.14, 'orb', { rough: 0.9, detail: 0.9 })
      for (const [x, y] of [
        [-0.1, 0.08],
        [0.1, 0.13],
        [0.13, -0.06],
        [-0.05, -0.12],
        [-0.17, -0.05],
        [0.02, 0.02],
      ])
        part(0x4a2410, x, y, 0.055, 0.08, 0.08, 0.06, 'orb')
      break
    case 'key':
      part(n ? 0x17151d : 0xfffaf0, 0, 0, 0, 0.5, 0.12, 0.13, 'box', { rough: 0.25, bevel: 0.015 })
      break
    case 'plank':
      part(0x17151d, 0, 0, 0, 1.3, 0.2, 0.5, 'box', { rough: 0.14 })
      break
    // Things held or aimed by a hand.
    case 'glove': {
      const r = part(0xe3262f, 0.1, 0.04, 0, 0.72, 0.66, 0.6, 'orb', { rough: 0.22 })
      r.castShadow = true
      part(0xe3262f, 0.0, 0.27, 0.2, 0.42, 0.22, 0.24, 'orb', { rough: 0.22 })
      rod(0xffffff, -0.32, 0, 0.24, 0.2, { rough: 0.5 })
      break
    }
    case 'tennisgun':
      rod(0x3b8eea, 0.05, 0, 0.28, 1.2, gloss)
      rod(0x2b2f3c, 0.66, 0, 0.31, 0.16, gloss)
      rod(0x15151c, 0.75, 0, 0.23, 0.02)
      part(0xffd23f, -0.3, 0.46, 0, 0.62, 0.5, 0.6, 'tube', gloss)
      for (const [x, z] of [
        [-0.42, 0.1],
        [-0.18, -0.06],
        [-0.28, 0.16],
      ])
        part(0xcdf02f, x, 0.72, z, 0.28, 0.28, 0.28, 'orb')
      break
    case 'staplergun':
      part(0xffb02e, 0, 0.08, 0, 1.15, 0.32, 0.3, 'box', { rough: 0.35, bevel: 0.07 })
      part(0x2b2f3c, 0.52, -0.06, 0, 0.18, 0.3, 0.32)
      part(0x2b2f3c, -0.3, -0.28, 0, 0.26, 0.5, 0.26).rotation.z = -0.25
      part(0xc9ced8, 0.1, 0.29, 0, 0.8, 0.08, 0.16, 'box', steel)
      break
    case 'plungergun':
      rod(0x8a5a33, -0.05, 0, 0.07, 1.1)
      mesh(new T.TorusGeometry(0.72, 0.05, 8, 28, 2), 0x8a5a33, -0.28, 0, 0).rotation.z = -1
      rod(0xd8342b, 0.55, 0.02, 0.15, 0.16, gloss)
      break
    case 'rocketgun':
      rod(0x5f6b3c, -0.05, 0, 0.24, 1.7, { rough: 0.6, detail: 0.6 })
      rod(0x2b2f3c, 0.82, 0, 0.3, 0.2)
      rod(0x15151c, 0.93, 0, 0.21, 0.02)
      part(0x2b2f3c, 0.1, -0.36, 0, 0.16, 0.42, 0.18).rotation.z = 0.2
      part(0xe8414f, 0.1, 0.3, 0.05, 0.34, 0.16, 0.14)
      break
    case 'hosegun':
      rod(0xe8414f, -0.22, 0, 0.17, 0.66, gloss)
      rod(0xffc933, 0.25, 0, 0.13, 0.4, brass)
      rod(0xffc933, 0.48, 0, 0.17, 0.1, brass)
      mesh(new T.TorusGeometry(0.4, 0.1, 8, 20, 2.3), 0xe9d7ae, -0.5, -0.4, 0).rotation.z = 0.6
      break
    case 'firegun':
      rod(0xe8414f, -0.3, 0.1, 0.17, 0.72, gloss)
      rod(0xffc933, -0.3, -0.2, 0.13, 0.66, gloss)
      rod(0x3a3d49, 0.3, 0.05, 0.07, 0.7, steel)
      rod(0x3a3d49, 0.66, 0.05, 0.14, 0.14, steel)
      part(0xffa53a, 0.78, 0.05, 0, 0.14, 0.1, 0.1, 'orb', { glow: 3 })
      break
    case 'zapgun':
      rod(0x3a3d49, -0.3, 0, 0.11, 0.66)
      for (let i = 0; i < 4; i++)
        mesh(
          new T.TorusGeometry(0.2 - i * 0.025, 0.035, 8, 20),
          0xe08a3c,
          0.02 + i * 0.12,
          0,
          0,
          brass,
        ).rotation.y = Math.PI / 2
      part(0x8fdcff, 0.56, 0, 0, 0.26, 0.26, 0.26, 'orb', { glow: 2.5 })
      break
    case 'freezegun':
      rod(0xf4f8ff, -0.15, 0, 0.19, 0.8, gloss)
      rod(0x4bb9f2, 0.02, 0, 0.2, 0.3, { glow: 0.5 })
      mesh(new T.ConeGeometry(0.17, 0.4, 7), 0xa9ecff, 0.45, 0, 0, {
        rough: 0.05,
        glow: 0.5,
        flat: true,
      }).rotation.z = -Math.PI / 2
      part(0x4a5a78, -0.25, -0.28, 0, 0.18, 0.4, 0.18).rotation.z = -0.25
      break
    case 'fangun':
      part(0xff8a1f, -0.22, 0.06, 0, 0.62, 0.56, 0.46, 'box', { rough: 0.35, bevel: 0.1 })
      mesh(new T.CylinderGeometry(0.11, 0.19, 0.9, 20), 0x2b2f3c, 0.46, -0.02, 0).rotation.z = -Math.PI / 2
      mesh(new T.TorusGeometry(0.19, 0.045, 8, 20, 3.3), 0x2b2f3c, -0.22, 0.36, 0)
      break
    case 'feather': {
      const s = new T.Shape()
      s.moveTo(-0.5, 0)
      s.quadraticCurveTo(0.1, 0.42, 0.85, 0.06)
      s.quadraticCurveTo(0.2, -0.3, -0.5, 0)
      const q = mesh(
        new T.ExtrudeGeometry(s, { depth: 0.02, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }),
        0xff8fc0,
        0,
        0,
        0,
        { rough: 1 },
      )
      q.rotation.z = 0.1
      rod(0xffffff, -0.15, 0.0, 0.02, 1.1)
      break
    }
    case 'bandage':
      part(0xffffff, 0, 0, 0, 0.86, 0.6, 0.34, 'box', { rough: 0.5, bevel: 0.07 })
      part(0xe8414f, 0, 0, 0.18, 0.34, 0.12, 0.03)
      part(0xe8414f, 0, 0, 0.18, 0.12, 0.34, 0.03)
      mesh(new T.TorusGeometry(0.15, 0.035, 8, 18, Math.PI), 0xc9ced8, 0, 0.3, 0, steel)
      rod(0xc9ced8, 0.3, 0.42, 0.022, 0.8, steel).rotation.z = 0.9
      break
    case 'bees': {
      for (let i = 0; i < 5; i++) {
        const b = w.group(g, Math.cos(i * 1.257) * 0.42, Math.sin(i * 1.257) * 0.34, (i % 2) * 0.2)
        bee(w, b)
        b.scale.setScalar(1.5)
        b.rotation.y = i % 2 ? 0.5 : 2.4
      }
      break
    }
    case 'flip':
      for (const k of [-1, 1]) {
        const a = mesh(
          extrude(
            [
              [-0.13, -0.4],
              [0.13, -0.4],
              [0.13, 0.12],
              [0.3, 0.12],
              [0, 0.52],
              [-0.3, 0.12],
              [-0.13, 0.12],
            ],
            0.14,
          ),
          k > 0 ? 0xffc933 : 0x8b6bff,
          k * 0.32,
          0,
          0,
          gloss,
        )
        if (k < 0) a.rotation.z = Math.PI
      }
      break
    case 'slow':
      part(0xffffff, 0, 0, 0, 1, 1, 0.22, 'orb', { rough: 0.3 })
      mesh(new T.TorusGeometry(0.5, 0.08, 10, 32), 0x3b8eea, 0, 0, 0, gloss)
      part(0x22222a, 0, 0.14, 0.13, 0.06, 0.32, 0.04)
      part(0x22222a, 0.1, 0, 0.13, 0.24, 0.06, 0.04)
      part(0xe8414f, 0, 0, 0.14, 0.1, 0.1, 0.06, 'orb')
      part(0x3b8eea, 0, 0.6, 0, 0.2, 0.14, 0.16, 'tube')
      break
    case 'size':
      part(0xffffff, -0.1, 0, 0, 0.62, 0.34, 0.32, 'orb', { rough: 0.2 })
      mesh(new T.ConeGeometry(0.28, 0.34, 24, 1, true), 0x54d98a, 0.42, 0, 0, gloss).rotation.z = Math.PI / 2
      part(0xc2ffd9, 0.5, 0, 0, 0.18, 0.18, 0.18, 'orb', { glow: 2 })
      part(0x54d98a, -0.2, -0.3, 0, 0.17, 0.4, 0.17).rotation.z = -0.2
      for (const x of [-0.1, 0.1])
        mesh(new T.TorusGeometry(0.19, 0.03, 8, 20), 0x54d98a, x, 0, 0).rotation.y = Math.PI / 2
      break
    case 'hole':
      part(0x05030c, 0, 0, 0, 0.62, 0.62, 0.62, 'orb', { rough: 1 })
      for (let i = 0; i < 3; i++) {
        const r = mesh(
          new T.TorusGeometry(0.46 + i * 0.1, 0.035, 8, 40),
          [0xffb35c, 0xff6fb0, 0x8b6bff][i],
          0,
          0,
          0,
          { glow: 2.4 - i * 0.5 },
        )
        r.rotation.x = 1.15
      }
      break
  }
  g.traverse((o) => {
    if (o instanceof T.Mesh && !(o.material as T.Material).transparent) o.castShadow = true
  })
}
export function bee(w: World, g: Root) {
  w.part(g, 0xffcc2b, 0, 0, 0, 0.2, 0.15, 0.15, 'orb')
  w.part(g, 0x22222a, -0.02, 0, 0, 0.05, 0.155, 0.155, 'orb')
  w.part(g, 0x22222a, 0.08, 0.01, 0, 0.08, 0.11, 0.11, 'orb')
  const wing = w.part(g, 0xffffff, -0.01, 0.1, 0, 0.11, 0.1, 0.2, 'orb', { opacity: 0.7 })
  g.userData.wing = wing
}
// Model used by a tool in a hand or at the wall, and in the shelf icon.
export const modelOf: Record<string, string> = {
  tennis: 'tennisgun',
  stapler: 'staplergun',
  plunger: 'plungergun',
  rocket: 'rocketgun',
  hose: 'hosegun',
  fire: 'firegun',
  zap: 'zapgun',
  freeze: 'freezegun',
  fan: 'fangun',
}
const wordCache = new Map<string, T.Material>()
export function words(text: string, color: string, back?: string, w = 512, h = 128) {
  const key = text + color + back
  let m = wordCache.get(key)
  if (m) return m
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  if (back) {
    g.fillStyle = back
    g.fillRect(0, 0, w, h)
  }
  g.fillStyle = color
  let size = h * 0.72
  const font = () => (g.font = `800 ${size}px 'Barlow Condensed','Outfit Variable',sans-serif`)
  font()
  size *= Math.min(1, (w * 0.92) / g.measureText(text).width)
  font()
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, w / 2, h * 0.54)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  m = new T.MeshStandardMaterial({ map, transparent: !back, roughness: 0.7 })
  wordCache.set(key, m)
  return m
}
// Cartoon glove that shows a player's cursor. `grip` closes the fingers.
export function cursor(w: World, g: Root, color: number) {
  const white = 0xfdfdff,
    f = { rough: 0.55 },
    open = w.group(g),
    shut = w.group(g)
  for (const q of [open, shut]) {
    w.part(q, white, 0, 0, 0, 0.5, 0.52, 0.24, 'orb', f)
    w.part(q, color, 0, -0.34, 0, 0.4, 0.2, 0.3, 'tube', { rough: 0.35 })
  }
  for (const [x, a] of [
    [-0.17, 0.28],
    [0, 0.02],
    [0.17, -0.24],
  ]) {
    const q = w.mesh(open, new T.CapsuleGeometry(0.075, 0.26, 6, 12), white, f)
    q.position.set(x * 1.3, 0.38, 0)
    q.rotation.z = a
    const k = w.mesh(shut, new T.CapsuleGeometry(0.085, 0.12, 6, 12), white, f)
    k.position.set(x, 0.16, 0.13)
    k.rotation.x = 0.7
  }
  const t = w.mesh(open, new T.CapsuleGeometry(0.075, 0.2, 6, 12), white, f)
  t.position.set(0.33, 0.06, 0.05)
  t.rotation.z = -0.95
  const u = w.mesh(shut, new T.CapsuleGeometry(0.08, 0.2, 6, 12), white, f)
  u.position.set(0.06, 0.0, 0.2)
  u.rotation.z = -1.2
  for (const x of [-0.09, 0.02, 0.13]) w.part(open, 0xc9ced8, x, 0.02, 0.115, 0.025, 0.17, 0.03)
  shut.visible = false
  g.userData.open = open
  g.userData.shut = shut
}
export const badge = () => (disc ??= target())
