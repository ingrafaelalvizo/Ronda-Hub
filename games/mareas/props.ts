// Obstacles and machines of a hole. Each prop reads the shared clock, so it matches the physics exactly.
import * as T from 'three'
import type { Root, World } from '../common/stage'
import { Clay } from './clay'
import { pose, venting, type Hole, holes } from './green'
import type { Theme } from './turf'

export type Prop = {
  at?: { x: number; z: number }
  update: (t: number, dt: number) => void
  hit?: (v: number) => void
}
const palette = (i: number) => Math.floor(i / 9)
export function crab(w: World, parent: Root, color: number, scale = 1) {
  const g = w.group(parent)
  g.scale.setScalar(scale)
  const body = w.group(g, 0, 0.26, 0)
  new Clay()
    .orb(color, 0, 0, 0, 0.86, 0.42, 0.62)
    .orb(0xffd9b8, 0, -0.07, 0.03, 0.74, 0.3, 0.56)
    .mesh(w, body, { rough: 0.45 })
  const eyes = [-1, 1].map((s) => {
    const e = w.group(body, s * 0.15, 0.2, 0.16)
    new Clay()
      .rod(color, 0, 0.05, 0, 0.03, 0.2)
      .orb(0xffffff, 0, 0.18, 0, 0.17)
      .orb(0x15131c, 0, 0.18, 0.055, 0.09)
      .mesh(w, e, { rough: 0.2 })
    return e
  })
  const claws = [-1, 1].map((s) => {
    const c = w.group(body, s * 0.42, 0.06, 0.18)
    new Clay()
      .pill(color, s * 0.09, 0, 0.06, 0.05, 0.12, [0.9, 0, 0])
      .orb(color, s * 0.13, 0.05, 0.22, 0.24, 0.2, 0.28)
      .orb(color, s * 0.05, 0.07, 0.4, 0.09, 0.1, 0.22, [0, s * 0.35, 0])
      .orb(color, s * 0.2, 0.07, 0.4, 0.09, 0.1, 0.22, [0, s * -0.35, 0])
      .mesh(w, c, { rough: 0.45 })
    return c
  })
  const legs = [-1, 1].map((s) => {
    const l = w.group(body, 0, 0, 0),
      c = new Clay()
    for (let i = 0; i < 3; i++) {
      const z = -0.18 + i * 0.15
      c.pill(color, s * 0.46, 0, z, 0.035, 0.16, [0, 0, s * 1.2]).pill(
        color,
        s * 0.58,
        -0.12,
        z,
        0.028,
        0.18,
        [0, 0, s * 0.35],
      )
    }
    c.mesh(w, l, { rough: 0.45 })
    return l
  })
  return (t: number, pace: number, cheer = 0) => {
    const k = t * 16
    body.position.y = 0.26 + Math.abs(Math.sin(k)) * 0.05 * pace + cheer * Math.abs(Math.sin(t * 9)) * 0.25
    body.rotation.z = Math.sin(k) * 0.07 * pace
    legs.forEach((l, i) => (l.rotation.x = Math.sin(k + i * 3.1) * 0.35 * pace))
    claws.forEach((c, i) => (c.rotation.x = -0.35 - cheer * 1.1 + Math.sin(t * 3 + i * 2) * 0.18))
    const shut = t % 3.7 < 0.13 ? 0.1 : 1
    eyes.forEach((e, i) => {
      e.scale.y = 0.5 + shut * 0.5
      e.rotation.z = Math.sin(t * 1.3 + i) * 0.14
    })
  }
}
export function props(w: World, group: Root, index: number, look: Theme): Prop[] {
  const h: Hole = holes[index],
    era = palette(index),
    out: Prop[] = [],
    lift = (x: number, z: number) => h.height(x, z)
  const mill = h.movers.find((m) => m.k === 'blade')
  // Fixed blocks: crates, dressed stone or coral, one batch
  const still = new Clay()
  h.blocks.forEach((b, n) => {
    const y = lift(b[0], b[1]),
      loop = h.tracks.some((t) => t.plan.k === 'loop' && Math.abs(t.plan.at[1] - b[1]) < 0.1)
    if (mill && n < 2) return
    const c = era === 1 ? 0x7b8298 : era === 2 ? 0xffb3a1 : loop ? 0xfff1d6 : 0xc78746
    still.box(c, b[0], y + 0.33, b[1], b[2], 0.86, b[3], [0, b[4] ?? 0, 0], 0.07)
    still.box(
      era === 1 ? 0xa7aec2 : era === 2 ? 0xffe0d6 : look.accent,
      b[0],
      y + 0.74,
      b[1],
      b[2] + 0.08,
      0.09,
      b[3] + 0.08,
      [0, b[4] ?? 0, 0],
      0.04,
    )
    if (era !== 0 || loop) return
    for (const s of [-1, 1])
      still.box(0x8f5a2c, b[0], y + 0.33, b[1] + (s * b[3]) / 2, b[2] * 0.94, 0.1, 0.05)
  })
  if (mill) {
    const [x, z] = [0, h.blocks[0][1]],
      y = lift(0, z),
      front = z + h.blocks[0][3] / 2
    for (const b of h.blocks) still.box(0xefe2c8, b[0], y + 0.35, b[1], b[2], 0.95, b[3], undefined, 0.08)
    still.box(0xefe2c8, x, y + 1.35, z, 2.6, 1.15, 1.8, undefined, 0.1)
    still.rod(0xf7ecd6, x, y + 2.7, z, 1.15, 1.9, undefined, 0.85, 20)
    still.rod(look.accent, x, y + 4.1, z, 1.12, 1, undefined, 0.08, 20)
    still.ring(0xb8743c, x, y + 0.62, front + 0.02, 0.5, 0.07)
    for (const s of [-1, 1]) still.box(0xb8743c, s * 0.52, y + 0.3, front, 0.12, 0.7, 0.14)
    for (const s of [-1, 1]) still.orb(0x5fc7e8, x + s * 0.4, y + 2.75, z + 1, 0.34, 0.44, 0.12)
    still.box(0xb8743c, x, y + 0.82, z, 5, 0.08, 2.04)
  }
  if (h.blocks.length) still.mesh(w, group, { rough: 0.75, detail: 0.6 })
  for (const q of h.posts) {
    const y = lift(...(q.at.slice(0, 2) as [number, number])),
      g = w.group(group, q.at[0], y, q.at[1])
    if (q.kick) {
      // Jellyfish: squash on impact, then ring out
      const top = w.group(g),
        c = [0xff86c0, 0x9b8cff, 0x5fe3e0][out.length % 3]
      new Clay()
        .orb(c, 0, 0.42, 0, q.r * 2.1, 0.75, q.r * 2.1)
        .mesh(w, top, { opacity: 0.72, glow: 0.35, rough: 0.1 })
      const inner = new Clay().orb(0xffffff, 0, 0.45, 0, q.r * 0.9, 0.36, q.r * 0.9)
      for (const s of [-1, 1]) inner.orb(0x231a33, s * 0.13, 0.42, q.r * 0.96, 0.09, 0.13, 0.05)
      for (let i = 0; i < 7; i++)
        inner.pill(c, Math.cos(i * 0.9) * q.r * 0.75, 0.16, Math.sin(i * 0.9) * q.r * 0.75, 0.035, 0.22)
      inner.mesh(w, top, { rough: 0.3 })
      let hit = 0
      out.push({
        at: { x: q.at[0], z: q.at[1] },
        hit: () => (hit = 1),
        update(t, dt) {
          hit = Math.max(0, hit - dt * 1.8)
          const k = Math.sin(hit * 26) * hit * 0.3 + Math.sin(t * 2.2 + q.at[0]) * 0.05
          top.scale.set(1 + k, 1 - k, 1 + k)
        },
      })
    } else if (h.movers.some((m) => m.k === 'disc')) {
      const lamp = w.group(g)
      new Clay()
        .rod(0xcfd6e6, 0, 0.6, 0, q.r, 1.2, undefined, q.r * 0.8, 24)
        .rod(0xc8443a, 0, 1.4, 0, q.r * 0.8, 0.5, undefined, q.r * 0.72, 24)
        .rod(0x2c3348, 0, 1.7, 0, q.r * 1.05, 0.1)
        .rod(0x2c3348, 0, 2.5, 0, q.r * 0.9, 0.4, undefined, 0.06)
        .mesh(w, g, { rough: 0.5 })
      new Clay().rod(0xffd98a, 0, 2.02, 0, 0.32, 0.55).mesh(w, lamp, { glow: 3 })
      out.push({ update: (t) => (lamp.rotation.y = t) })
    } else
      new Clay()
        .rod(era === 1 ? 0x59617a : 0x355a78, 0, 0.35, 0, q.r, 0.8, undefined, q.r * 0.86, 20)
        .orb(era === 2 ? 0xff9fb6 : 0xfff1d6, 0, 0.8, 0, q.r * 2.3, 0.3, q.r * 2.3)
        .ring(look.accent, 0, 0.42, 0, q.r * 0.98, 0.05, [Math.PI / 2])
        .mesh(w, g, { rough: 0.5 })
  }
  for (const m of h.movers) {
    const g = w.group(group),
      place = (t: number) => {
        const p = pose(m, t)
        g.position.set(p.x, lift(p.x, p.z), p.z)
        return p
      }
    if (m.k === 'slide' && m.look === 'crab') {
      const act = crab(w, g, 0xf0523d, 1.15)
      out.push({
        update(t) {
          place(t)
          act(t + m.at[1], Math.abs(Math.cos(t * m.speed + (m.phase ?? 0))))
        },
      })
    } else if (m.k === 'slide') {
      const c = new Clay()
      for (let i = 0; i < 5; i++)
        c.box(
          i % 2 ? 0xffffff : look.accent,
          ((i - 2) * m.w) / 5,
          0.38,
          0,
          m.w / 5 + 0.004,
          0.6,
          m.d,
          undefined,
          0.02,
        )
      for (const s of [-1, 1]) c.rod(0x33425c, (s * m.w) / 2.4, 0.08, 0, 0.09, m.d * 1.1, [Math.PI / 2])
      c.mesh(w, g, { rough: 0.45 })
      new Clay()
        .box(
          0x33425c,
          m.at[0],
          lift(m.at[0], m.at[1]) + 0.008,
          m.at[1],
          m.w + Math.abs(m.by[0]) * 2,
          0.015,
          0.1,
        )
        .mesh(w, group)
      out.push({ update: place })
    } else if (m.k === 'ferry') {
      const c = new Clay()
      for (let i = 0; i < 11; i++)
        c.box(
          i % 2 ? 0xd99a55 : 0xc78746,
          0,
          -0.07,
          ((i - 5) * m.d) / 11,
          m.w,
          0.13,
          m.d / 11 - 0.02,
          undefined,
          0.02,
        )
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++)
          c.rod(i % 2 ? 0x3f7fb0 : 0xe8573f, (s * m.w) / 2.7, -0.4, (i - 1) * 1.45, 0.29, 1.2, [Math.PI / 2])
        c.rod(0xfff1d6, (s * m.w) / 2 - s * 0.06, 0.5, m.d / 2 - 0.1, 0.045, 1.1).orb(
          0xffc94a,
          (s * m.w) / 2 - s * 0.06,
          1.1,
          m.d / 2 - 0.1,
          0.18,
        )
      }
      c.mesh(w, g, { rough: 0.7, detail: 0.6 })
      out.push({
        update(t) {
          const p = pose(m, t)
          g.position.set(p.x, 0, p.z)
          g.rotation.z = Math.sin(t * 1.7) * 0.008
        },
      })
    } else if (m.k === 'spin') {
      const c = new Clay()
      for (let i = 0; i < 6; i++)
        c.box(
          i % 2 ? 0xfff6e4 : look.accent,
          ((i - 2.5) * m.len) / 6,
          0.32,
          0,
          m.len / 6 + 0.004,
          0.26,
          0.26,
          undefined,
          0.03,
        )
      for (const s of [-1, 1]) c.orb(0xffc94a, (s * m.len) / 2, 0.32, 0, 0.34)
      c.mesh(w, g, { rough: 0.4 })
      new Clay()
        .rod(0x33425c, 0, 0.3, 0, 0.24, 0.72, undefined, 0.2)
        .orb(0xffc94a, 0, 0.7, 0, 0.3)
        .mesh(w, g, { rough: 0.4 })
      out.push({ update: (t) => (g.rotation.y = place(t).a) })
    } else if (m.k === 'blade') {
      g.position.set(m.at[0], lift(m.at[0], m.at[1]) + 2.55, m.at[1] + 0.28)
      const c = new Clay()
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2,
          at = (r: number, side = 0): [number, number] => [
            Math.sin(a) * r + Math.cos(a) * side,
            -Math.cos(a) * r + Math.sin(a) * side,
          ]
        c.box(0x9a6233, ...at(1.2), 0, 0.1, 2.4, 0.08, [0, 0, a])
        c.box(i % 2 ? 0xfff6e4 : look.accent, ...at(1.45, 0.3), 0, 0.56, 1.65, 0.05, [0, 0, a])
        for (let k = 0; k < 4; k++)
          c.box(0x9a6233, ...at(0.8 + k * 0.43, 0.3), 0.035, 0.58, 0.05, 0.04, [0, 0, a])
      }
      c.rod(0x33425c, 0, 0, 0, 0.2, 0.7, [Math.PI / 2]).orb(0xffc94a, 0, 0, 0.36, 0.3)
      c.mesh(w, g, { rough: 0.6 })
      out.push({ update: (t) => (g.rotation.z = pose(m, t).a) })
    } else if (m.k === 'swing') {
      const y = lift(m.at[0], m.at[1]),
        high = 4.4,
        arm = w.group(g, 0, high, 0)
      g.position.set(m.at[0], y, m.at[1])
      const frame = new Clay()
      for (const s of [-1, 1]) {
        frame.box(0x5a4030, s * 3.6, high / 2 - 0.8, 0, 0.24, high + 1.8, 0.24)
        frame.box(0x5a4030, s * 3.1, high - 0.35, 0, 1.3, 0.14, 0.16, [0, 0, s * -0.7])
      }
      frame.box(0x6d4c36, 0, high + 0.12, 0, 7.8, 0.26, 0.3)
      frame.mesh(w, g, { detail: 0.7 })
      const c = new Clay(),
        l = high - m.r
      for (let i = 0; i < 12; i++)
        c.ring(0x8791a8, 0, -0.2 - i * 0.24, 0, 0.09, 0.028, [0, i % 2 ? Math.PI / 2 : 0, 0])
      c.rod(0x3c465e, 0, -l + 0.45, 0, 0.09, 1.35)
        .box(0x3c465e, 0, -l + 0.95, 0, 0.85, 0.12, 0.12)
        .add(new T.TorusGeometry(0.52, 0.1, 10, 20, Math.PI), 0x3c465e, 0, -l + 0.32, 0, [Math.PI, 0, 0])
      for (const s of [-1, 1])
        c.add(new T.ConeGeometry(0.17, 0.34, 8), 0x3c465e, s * 0.54, -l + 0.4, 0, [0, 0, s * 0.3])
      c.mesh(w, arm, { metal: 0.6, rough: 0.45 })
      const shade = new Clay().rod(look.accent, 0, 0, 0, 0.3, 0.012).mesh(w, g, { opacity: 0.5 })
      out.push({
        update(t) {
          const p = pose(m, t)
          arm.rotation.z = Math.atan2(p.x - m.at[0], high - 1.6)
          shade.position.set(p.x - m.at[0], 0.02, 0)
          shade.visible = p.y < 0.4
        },
      })
    } else if (m.k === 'clam') {
      g.position.set(m.at[0], lift(m.at[0], m.at[1]), m.at[1])
      const shell = (c: Clay, up: number) => {
        for (let i = -3; i <= 3; i++)
          c.orb(
            Math.abs(i) % 2 ? 0xf48aa8 : 0xffc3cf,
            i * m.w * 0.13,
            up * 0.04,
            0,
            m.w * 0.17,
            0.2,
            m.d * (1.2 - Math.abs(i) * 0.09),
            [0, i * -0.05, 0],
            12,
          )
        return c
      }
      const low = w.group(g, 0, 0, 0),
        top = w.group(g, 0, 0.08, -m.d / 2)
      const back = w.group(top, 0, 0, m.d / 2)
      shell(new Clay(), -1).mesh(w, low, { rough: 0.35 })
      shell(new Clay(), 1)
        .orb(0xffffff, -0.26, 0.17, 0.24, 0.17)
        .orb(0xffffff, 0.26, 0.17, 0.24, 0.17)
        .orb(0x231a33, -0.26, 0.18, 0.31, 0.09)
        .orb(0x231a33, 0.26, 0.18, 0.31, 0.09)
        .mesh(w, back, { rough: 0.35 })
      out.push({
        update(t) {
          // Sunk flat while open, standing tall while shut
          const { y } = pose(m, t)
          low.position.y = -0.2 + y * 0.28
          top.position.y = -0.24 + y * 0.62
          top.rotation.x = -y * 0.35 + (y > 0.95 ? Math.sin(t * 22) * 0.015 : 0)
        },
      })
    }
  }
  for (const q of h.zones) {
    if (q.k !== 'jet') continue
    const [x, z, r] = q.disc!,
      y = lift(x, z)
    const c = new Clay().ring(0xfff3f0, x, y + 0.01, z, r, 0.05, [Math.PI / 2])
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9,
        d = i ? r * 0.55 : 0
      c.rod(0x0c5661, x + Math.cos(a) * d, y + 0.012, z + Math.sin(a) * d, 0.11, 0.012)
    }
    c.mesh(w, group, { rough: 0.4 })
    out.push({
      at: { x, z },
      update(t, dt) {
        const on = venting(t),
          warm = t % 2.4 > 1.7
        if (Math.random() < dt * (on ? 60 : warm ? 14 : 3))
          w.fx.emit(x + (Math.random() - 0.5) * r * 1.5, y + 0.1, z + (Math.random() - 0.5) * r * 1.5, {
            sprite: 'ring',
            n: 1,
            color: 0xd8ffff,
            size: on ? 0.22 : 0.12,
            life: on ? 0.8 : 0.6,
            speed: on ? 6 : 1.4,
            dir: [0, 1, 0],
            spread: 0.05,
            gravity: 0,
            add: 0.6,
            alpha: 0.8,
          })
      },
    })
  }
  return out
}
