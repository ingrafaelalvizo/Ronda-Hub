// Searchable furniture, crashed pods and the breaker box. Every piece has a part that swings open.
import * as T from 'three'
import { clayMaterial, free, solid, type Clay, type Finish } from './clay'
import type { CacheKind } from './data'
import type { Cache, Level } from './ground'
import { joint, shape } from './models'
import { loft, sweep } from './sculpt'

const steel: Finish = { metal: 0.6, rough: 0.5 },
  paint: Finish = { metal: 0.3, rough: 0.55 },
  hollow = 0x0c0d10
const tints = [0x4f6a5c, 0x6b5a48, 0x4c5a72, 0x7a4a38]
type Part = {
  at: [number, number, number]
  open: (g: T.Object3D, u: number) => void
  draw: (c: Clay) => void
}
const designs: Record<CacheKind, { shell: (c: Clay, n: number) => void; parts: (n: number) => Part[] }> = {
  locker: {
    shell(c, n) {
      const t = tints[n % 4]
      for (const s of [-1, 1]) c.box(t, s * 0.48, 1.02, 0, 0.04, 2.02, 0.54, paint)
      c.box(t, 0, 1.02, -0.25, 0.96, 2.02, 0.04, paint)
        .box(t, 0, 2.03, 0, 1, 0.05, 0.56, paint)
        .box(0x2c2f36, 0, 0.05, 0, 1, 0.1, 0.54, steel)
        .box(t, 0, 1.02, 0, 0.03, 1.94, 0.5, paint)
      c.box(hollow, 0, 1.02, -0.22, 0.92, 1.92, 0.02, { rough: 1 })
      for (const s of [-1, 1])
        c.box(0x3a3f4a, s * 0.24, 1.62, 0, 0.44, 0.03, 0.46, steel).tube(
          0x6d7480,
          s * 0.24,
          1.52,
          0,
          0.02,
          0.44,
          0.02,
          { ...steel, rot: [0, 0, Math.PI / 2] },
        )
      c.box(0x8a5a4a, -0.24, 1.72, 0, 0.26, 0.14, 0.24, { rough: 0.9, bevel: 0.04 })
    },
    parts: (n) =>
      [-1, 1].map((s) => ({
        at: [s * 0.46, 1.05, 0.27],
        open: (g, u) => (g.rotation.y = s * u * (s < 0 ? 1.9 : 1.25)),
        draw: (c) => {
          const t = tints[n % 4]
          c.box(t, -s * 0.23, 0, 0, 0.45, 1.9, 0.035, { ...paint, bevel: 0.012 })
          for (let i = 0; i < 4; i++)
            c.box(0x16181d, -s * 0.23, 0.6 + i * 0.06, 0.018, 0.26, 0.022, 0.012, { rough: 0.8 })
          c.box(0xc8c3b4, -s * 0.23, 0.42, 0.02, 0.14, 0.07, 0.01, { rough: 0.8 })
            .box(0x9aa1ad, -s * 0.39, -0.02, 0.035, 0.03, 0.16, 0.035, steel)
            .box(shadeOf(t), -s * 0.23, -0.72, 0.02, 0.38, 0.22, 0.008, paint)
        },
      })),
  },
  drawer: {
    shell(c, n) {
      const t = [0x6b5038, 0x5c6470, 0x54604e][n % 3]
      c.box(t, 0, 0.98, 0, 1.32, 0.07, 0.62, { ...paint, bevel: 0.02 })
      for (const s of [-1, 1]) c.box(t, s * 0.62, 0.5, 0, 0.06, 0.94, 0.56, paint)
      c.box(t, 0, 0.5, -0.26, 1.24, 0.94, 0.04, paint)
        .box(hollow, 0, 0.5, -0.02, 1.18, 0.86, 0.4, { rough: 1 })
        .box(0x2c2f36, 0, 0.04, 0, 1.24, 0.08, 0.5, steel)
      // What the last shift left behind.
      if (n % 2)
        c.box(0x3a4250, -0.3, 1.15, -0.08, 0.42, 0.3, 0.08, { ...paint, rot: [-0.18, 0.2, 0] }).box(
          0x1d4a44,
          -0.29,
          1.15,
          -0.035,
          0.35,
          0.23,
          0.01,
          { glow: 0.25, rot: [-0.18, 0.2, 0] },
        )
      else
        c.tube(0x8a3a2c, 0.34, 1.07, 0, 0.09, 0.12, 0.09, { rough: 0.5 })
          .box(0xcfc6ae, -0.1, 1.02, 0.05, 0.3, 0.015, 0.22, { rough: 1, rot: [0, 0.4, 0] })
          .box(0xbfb59c, -0.16, 1.035, 0, 0.3, 0.012, 0.22, { rough: 1, rot: [0, -0.2, 0] })
    },
    parts: (n) =>
      [0, 1, 2].map((i) => ({
        at: [0, 0.22 + i * 0.29, 0.2],
        open: (g, u) => {
          g.position.z = 0.2 + u * [0.12, 0.34, 0.2][(i + n) % 3]
          g.rotation.z = u * [0, 0, 0.05][(i + n) % 3]
        },
        draw: (c) => {
          const t = [0x7a5c42, 0x6b7481, 0x606d58][n % 3]
          c.box(t, 0, 0, 0.09, 1.16, 0.26, 0.03, { ...paint, bevel: 0.012 }).box(
            shadeOf(t),
            0,
            -0.1,
            -0.1,
            1.1,
            0.03,
            0.36,
            paint,
          )
          for (const s of [-1, 1]) c.box(shadeOf(t), s * 0.54, -0.02, -0.1, 0.03, 0.18, 0.36, paint)
          c.box(0xb0b6c0, 0, 0.02, 0.125, 0.24, 0.03, 0.035, steel)
        },
      })),
  },
  crate: {
    shell(c, n) {
      const t = [0x7a5c3c, 0x55624a, 0x5e5247][n % 3]
      for (const s of [-1, 1])
        c.box(t, s * 0.54, 0.38, 0, 0.07, 0.72, 0.78, { rough: 0.85 }).box(
          t,
          0,
          0.38,
          s * 0.36,
          1.06,
          0.72,
          0.07,
          { rough: 0.85 },
        )
      c.box(hollow, 0, 0.1, 0, 1, 0.1, 0.66, { rough: 1 })
      for (const s of [-1, 1])
        for (const z of [-1, 1])
          c.box(0x4b5160, s * 0.54, 0.38, z * 0.36, 0.12, 0.76, 0.12, { ...steel, bevel: 0.02 })
      c.box(0xd9b23c, 0, 0.42, 0.4, 0.44, 0.2, 0.01, { rough: 0.8 }).box(
        0x2a2320,
        0,
        0.42,
        0.407,
        0.36,
        0.05,
        0.006,
        { rough: 0.8 },
      )
      for (let i = 0; i < 5; i++)
        c.box(0xb09a6a, (i - 2) * 0.18, 0.2, Math.sin(i * 3) * 0.2, 0.22, 0.12, 0.3, {
          rough: 1,
          rot: [0, i, 0.2],
          bevel: 0.04,
        })
    },
    parts: (n) => [
      {
        at: [0, 0.76, -0.36],
        open: (g, u) => {
          g.rotation.set(-u * 1.15, 0, u * 0.09)
          g.position.y = 0.76 + u * 0.04
        },
        draw: (c) => {
          const t = [0x86674a, 0x5f6d53, 0x6a5d50][n % 3]
          for (let i = 0; i < 4; i++)
            c.box(t, 0, 0.035, 0.09 + i * 0.19, 1.14, 0.06, 0.18, { rough: 0.85, bevel: 0.012 })
          for (const s of [-1, 1])
            c.box(0x4b5160, s * 0.42, 0.05, 0.37, 0.08, 0.07, 0.8, { ...steel, bevel: 0.01 })
          c.box(0x9aa1ad, 0, 0.02, 0.77, 0.12, 0.1, 0.05, steel)
        },
      },
    ],
  },
  body: {
    // An old expedition member, slumped against the wall in a dusty suit.
    shell(c, n) {
      const t = [0x9a6a35, 0x5e6e7c, 0x7d7a6a][n % 3],
        cloth: Finish = { rough: 0.95 }
      loft(
        c,
        [
          { y: 0, w: 0.2, d: 0.15 },
          { y: 0.24, w: 0.19, d: 0.13 },
          { y: 0.46, w: 0.22, d: 0.13 },
          { y: 0.56, w: 0.1, d: 0.09 },
        ],
        { color: t, ...cloth, round: [0.5, 0.5] },
        [0, 0.1, -0.12],
        [-0.28, 0, 0.1],
      )
      // Cracked helmet, tilted.
      c.ball(0xc8c2b2, 0.09, 0.78, -0.16, 0.33, 0.34, 0.33, { rough: 0.5 })
        .ball(0x0d1014, 0.11, 0.76, -0.06, 0.26, 0.22, 0.2, { rough: 0.1, metal: 0.5 })
        .ball(0xe4dcc6, 0.11, 0.75, -0.02, 0.17, 0.18, 0.12, { rough: 0.8 })
      for (const s of [-1, 1]) c.ball(0x0a0a0c, 0.11 + s * 0.035, 0.77, 0.042, 0.045, 0.05, 0.03)
      for (const s of [-1, 1]) {
        sweep(
          c,
          [
            [s * 0.1, 0.12, -0.04],
            [s * 0.2, s > 0 ? 0.4 : 0.14, 0.3],
            [s * 0.24, 0.1, s > 0 ? 0.42 : 0.72],
          ],
          [0.1, 0.085, 0.07],
          t,
          cloth,
        )
        c.box(0x2f2a26, s * 0.25, 0.09, s > 0 ? 0.5 : 0.82, 0.13, 0.13, 0.27, { rough: 0.7, bevel: 0.04 })
        sweep(
          c,
          [
            [s * 0.2, 0.58, -0.17],
            [s * 0.36, 0.34, -0.08],
            [s * (s > 0 ? 0.3 : 0.46), 0.1, 0.12],
          ],
          [0.075, 0.06, 0.05],
          t,
          cloth,
        )
        for (let i = 0; i < 3; i++)
          c.limb(
            0xe4dcc6,
            [s * (s > 0 ? 0.3 : 0.46) + (i - 1) * 0.025, 0.08, 0.14],
            [s * (s > 0 ? 0.3 : 0.46) + (i - 1) * 0.04, 0.02, 0.25],
            0.011,
            0.007,
            { rough: 0.8 },
          )
      }
      c.box(0x3a2c25, 0, 0.17, 0.02, 0.46, 0.06, 0.04, { rough: 0.6 }).tube(
        0x6d7480,
        -0.18,
        0.42,
        -0.3,
        0.14,
        0.42,
        0.14,
        { ...steel, rot: [-0.2, 0, 0.2] },
      )
      c.ball(0x2a0f10, 0.1, 0.006, 0.3, 1.1, 0.012, 0.9, { rough: 0.35 })
    },
    parts: () => [
      {
        at: [-0.42, 0.02, 0.3],
        open: (g, u) => g.rotation.set(-u * 0.5, u * 0.7, u * 0.3),
        draw: (c) =>
          c
            .box(0x5a4a36, 0, 0.14, 0, 0.32, 0.27, 0.2, { rough: 0.9, bevel: 0.05 })
            .box(0x3c3126, 0, 0.27, 0.02, 0.33, 0.05, 0.22, { rough: 0.9, bevel: 0.02 })
            .box(0xc9a14a, 0, 0.2, 0.108, 0.05, 0.05, 0.012, steel),
      },
    ],
  },
  vent: {
    shell(c) {
      c.box(hollow, 0, 0.6, 0, 0.86, 0.66, 0.05, { rough: 1 })
      for (const s of [-1, 1])
        c.box(0x6d7480, s * 0.47, 0.6, 0.02, 0.09, 0.84, 0.1, steel).box(
          0x6d7480,
          0,
          0.6 + s * 0.37,
          0.02,
          1.02,
          0.09,
          0.1,
          steel,
        )
      for (let i = 0; i < 3; i++)
        c.limb(
          0x2f1c1a,
          [-0.2 + i * 0.2, 0.28, 0.04],
          [-0.24 + i * 0.22, 0.02 - i * 0.01, 0.07],
          0.014,
          0.004,
          { rough: 0.3 },
        )
    },
    parts: () => [
      {
        at: [-0.42, 0.93, 0.06],
        open: (g, u) => {
          g.rotation.set(u * 0.12, 0, -u * 1.25)
        },
        draw: (c) => {
          for (let i = 0; i < 6; i++)
            c.box(0x7d8490, 0.42, -0.06 - i * 0.11, 0.015, 0.84, 0.055, 0.02, { ...steel, rot: [0.6, 0, 0] })
          for (const s of [0, 1]) c.box(0x5a606b, 0.02 + s * 0.8, -0.33, 0.015, 0.05, 0.68, 0.03, steel)
        },
      },
    ],
  },
  panel: {
    shell(c) {
      c.box(hollow, 0, 1.2, 0, 0.86, 1.06, 0.04, { rough: 1 })
      for (let i = 0; i < 5; i++)
        sweep(
          c,
          [
            [-0.36 + i * 0.17, 1.68, 0.02],
            [-0.3 + i * 0.13, 1.3, 0.024],
            [-0.36 + i * 0.18, 0.72, 0.02],
          ],
          [0.012, 0.012, 0.012],
          [0x9a3a2c, 0x3a5a8a, 0xc9a14a, 0x4b5160, 0x4f7a5a][i],
          { rough: 0.6, seg: 6 },
        )
      c.box(0xff5a2e, 0.28, 1.55, 0.035, 0.03, 0.03, 0.02, { glow: 1.6 })
    },
    parts: (n) => [
      {
        at: [0.44, 1.74, 0.058],
        open: (g, u) => {
          g.rotation.z = u * (1.2 + (n % 3) * 0.2)
          g.position.y = 1.74 - u * 0.1
        },
        draw: (c) => {
          const t = [0x77725f, 0x6b7481, 0x7a5140][n % 3]
          c.box(t, -0.44, -0.54, 0, 0.94, 1.14, 0.035, { ...paint, bevel: 0.014, rot: [0, 0, 0.03] })
          for (const x of [-0.84, -0.06])
            for (const y of [-0.06, -1.04]) c.ball(0xa8aeb8, x, y, 0.022, 0.045, 0.045, 0.025, steel)
          c.box(0xd9b23c, -0.44, -0.3, 0.021, 0.3, 0.24, 0.006, { rough: 0.8, rot: [0, 0, 0.03] }).box(
            0x22252d,
            -0.44,
            -0.3,
            0.026,
            0.05,
            0.14,
            0.006,
            { rough: 0.8 },
          )
        },
      },
    ],
  },
  wreck: {
    shell(c) {
      const scorch = (a: number, y: number) =>
        y > 0.75 || Math.sin(a * 3 + y * 5) > 0.75 ? 0x2b2a2c : Math.abs(y + 0.3) < 0.12 ? 0xd9622b : 0xb9b3a4
      // Escape pod, nose in the ground.
      loft(
        c,
        [
          { y: -1.3, w: 0.42, d: 0.42 },
          { y: -0.9, w: 0.72, d: 0.72 },
          { y: 0.4, w: 0.76, d: 0.76 },
          { y: 1.1, w: 0.56, d: 0.58 },
          { y: 1.4, w: 0.25, d: 0.25 },
        ],
        {
          color: scorch,
          ...paint,
          seg: 30,
          sub: 6,
          round: [0.4, 0.8],
          bump: (a, y) => Math.sin(a * 5 + y * 4) * 0.02,
        },
        [0, 0.62, 0],
        [0, 0, Math.PI / 2 - 0.13],
      )
      c.box(hollow, 0.12, 0.72, 0.73, 0.84, 0.74, 0.14, { rough: 1 })
      for (const s of [-1, 1])
        c.box(0x5a606b, 0.12 + s * 0.46, 0.72, 0.76, 0.07, 0.86, 0.12, steel).box(
          0x5a606b,
          0.12,
          0.72 + s * 0.41,
          0.76,
          0.98,
          0.07,
          0.12,
          steel,
        )
      c.tube(0x3a3f4a, 1.45, 0.86, 0, 0.7, 0.4, 0.7, { ...steel, rot: [0, 0, Math.PI / 2], sides: 14 })
      for (let i = 0; i < 9; i++)
        c.box(
          i % 2 ? 0x5a606b : 0x8f8a7c,
          -1.6 + Math.sin(i * 4) * 0.9,
          0.05,
          Math.cos(i * 5) * 1.5,
          0.3,
          0.04,
          0.2,
          { ...steel, rot: [i, i * 2, 0.3] },
        )
      sweep(
        c,
        [
          [-0.7, 1.2, -0.3],
          [-0.9, 1.9, -0.3],
          [-1.3, 2.3, -0.2],
        ],
        [0.03, 0.025, 0.02],
        0x6d7480,
        steel,
      )
      c.ball(0xff4a2e, -1.3, 2.34, -0.2, 0.09, 0.09, 0.09, { glow: 3 })
    },
    parts: () => [
      {
        at: [0.58, 0.72, 0.83],
        open: (g, u) => (g.rotation.y = u * 1.9),
        draw: (c) =>
          c
            .box(0xb9b3a4, -0.46, 0, 0, 0.9, 0.78, 0.06, { ...paint, bevel: 0.03 })
            .box(0x1a2a34, -0.46, 0.14, 0.032, 0.34, 0.26, 0.012, { rough: 0.1, metal: 0.5 })
            .box(0xd9622b, -0.46, -0.22, 0.034, 0.6, 0.08, 0.01, paint)
            .box(0x9aa1ad, -0.82, 0, 0.06, 0.04, 0.24, 0.05, steel),
      },
    ],
  },
}
function shadeOf(hex: number) {
  return new T.Color(hex).multiplyScalar(0.72).getHex()
}
type Piece = { cache: Cache; g: T.Group; parts: { g: T.Group; open: Part['open'] }[]; u: number }
export class Stash {
  root = new T.Group()
  readonly list: Piece[]
  private lever?: T.Group
  private bulbs?: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  constructor(lv: Level) {
    const mat = clayMaterial({ detail: 0.95, wear: 0.8 })
    this.list = lv.caches.map((cache, i) => {
      const d = designs[cache.kind],
        g = new T.Group(),
        n = i % 12
      g.position.set(cache.x, cache.y, cache.z)
      g.rotation.y = cache.yaw
      solid(
        g,
        shape(`stash/${cache.kind}/${n}`, (c) => d.shell(c, n)),
        mat,
      )
      const parts = d.parts(n).map((p, k) => {
        const j = joint(g, ...p.at)
        solid(j, shape(`stash/${cache.kind}/${n}/${k}`, p.draw), mat)
        return { g: j, open: p.open }
      })
      this.root.add(g)
      return { cache, g, parts, u: 0 }
    })
    const b = lv.breaker
    if (!b) return
    const g = new T.Group()
    g.position.set(b.x, b.y, b.z)
    g.rotation.y = b.yaw
    solid(
      g,
      shape('stash/breaker', (c) => {
        c.box(0x4b5160, 0, 0, 0, 0.78, 1.05, 0.2, { ...steel, bevel: 0.03 }).box(
          0x23262d,
          0,
          0,
          0.09,
          0.64,
          0.9,
          0.05,
          { rough: 0.8 },
        )
        for (let i = 0; i < 8; i++)
          c.box(
            i % 3 ? 0x14161a : 0x3a3f4a,
            -0.17 + (i % 2) * 0.34,
            0.3 - Math.floor(i / 2) * 0.13,
            0.12,
            0.2,
            0.08,
            0.04,
            { rough: 0.5 },
          )
        c.box(0xe9b949, 0, 0.62, 0.02, 0.78, 0.14, 0.16, { rough: 0.7 })
        for (let i = 0; i < 5; i++)
          c.box(0x22252d, -0.3 + i * 0.15, 0.62, 0.102, 0.06, 0.14, 0.006, { rough: 0.7, rot: [0, 0, 0.5] })
        for (const x of [-0.24, 0, 0.24]) c.tube(0x3a3f4a, x, 1.4, 0, 0.09, 1.7, 0.09, steel)
      }),
      mat,
    )
    this.lever = joint(g, 0, -0.32, 0.14)
    solid(
      this.lever,
      shape('stash/lever', (c) =>
        c
          .box(0x6d7480, 0, 0.1, 0.05, 0.05, 0.24, 0.05, steel)
          .box(0xff4a3a, 0, 0.22, 0.07, 0.3, 0.07, 0.07, { rough: 0.35, bevel: 0.02 }),
      ),
      mat,
    )
    this.bulbs = new T.Mesh(new T.BoxGeometry(0.5, 0.05, 0.03), new T.MeshBasicMaterial())
    this.bulbs.position.set(0, 0.44, 0.13)
    g.add(this.bulbs)
    this.root.add(g)
  }
  update(
    dt: number,
    t: number,
    searched: ArrayLike<number>,
    power: boolean,
    cam: T.Vector3,
    inside: boolean,
  ) {
    this.list.forEach((p, i) => {
      const { x, z, room } = p.cache
      p.g.visible = room >= 0 === inside && Math.hypot(x - cam.x, z - cam.z) < (inside ? 34 : 90)
      const to = searched[i] ? 1 : 0
      if (p.u === to) return
      p.u += (to - p.u) * Math.min(1, dt * 6)
      if (Math.abs(p.u - to) < 0.003) p.u = to
      for (const q of p.parts) q.open(q.g, p.u + Math.sin(p.u * Math.PI) * 0.12)
    })
    if (this.lever) this.lever.rotation.x += ((power ? 0 : 1.9) - this.lever.rotation.x) * Math.min(1, dt * 8)
    this.bulbs?.material.color
      .setHex(power ? 0x3dff8a : 0xff4a2e)
      .multiplyScalar(power ? 1.4 : Math.sin(t * 6) > 0 ? 3 : 0.4)
  }
  close() {
    free(this.root)
  }
}
