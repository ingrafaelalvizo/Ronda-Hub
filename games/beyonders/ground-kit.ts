// Buildings are written once as functions over a Kit. The server runs them with SolidKit and keeps only what blocks
// movement. The client runs the same functions with a Clay kit, so what you see is what you bump into.
import type { Solid, Spot, SpotKind, V3 } from './data'

export type Fin = {
  rough?: number
  metal?: number
  glow?: number
  bevel?: number
  rot?: V3
  top?: number // upper radius of a tube, 0.5 is straight
  sides?: number
  plain?: boolean
  solid?: boolean // blocks movement. Only turns around y are allowed
  thin?: boolean // rails and fences: stop feet, not shots
}
// Palette entry 1, painted with the color of whoever holds the town.
export const flag = 0xff0601
export type Post = 'guard' | 'folk' | 'patrol' | 'post'
type Dim = [c: number, x: number, y: number, z: number, w: number, h: number, d?: number, o?: Fin]

export abstract class Kit {
  x = 0
  y = 0
  z = 0
  yaw = 0
  protected tilted = 0
  constructor(readonly terrain: (x: number, z: number) => number) {}
  // Frame-local point to world.
  world(x: number, z: number): [number, number] {
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw)
    return [this.x + x * c + z * s, this.z - x * s + z * c]
  }
  // Terrain height at a frame-local point, measured from the frame.
  ground(x: number, z: number) {
    return this.terrain(...this.world(x, z)) - this.y
  }
  at(x: number, y: number, z: number, yaw: number, draw: () => void) {
    const old = [this.x, this.y, this.z, this.yaw]
    ;[this.x, this.z] = this.world(x, z)
    this.y += y
    this.yaw += yaw
    this.enter(x, y, z, 0, yaw, 0)
    draw()
    this.exit()
    ;[this.x, this.y, this.z, this.yaw] = old
    return this
  }
  // Free rotation for visuals. Nothing inside blocks movement.
  tilt(x: number, y: number, z: number, rx: number, ry: number, rz: number, draw: () => void, scale = 1) {
    this.tilted++
    this.enter(x, y, z, rx, ry, rz, scale)
    draw()
    this.exit()
    this.tilted--
    return this
  }
  protected enter(_x: number, _y: number, _z: number, _rx: number, _ry: number, _rz: number, _s = 1) {}
  protected exit() {}
  // Small parts that only matter up close.
  fine(draw: () => void) {
    draw()
  }
  abstract box(...a: Dim): this
  abstract tube(...a: Dim): this
  abstract ball(...a: Dim): this
  abstract dome(...a: Dim): this
  abstract cone(...a: Dim): this
  abstract gem(...a: Dim): this
  abstract ring(c: number, x: number, y: number, z: number, r: number, t: number, o?: Fin): this
  abstract limb(c: number, a: V3, b: V3, r0: number, r1?: number, o?: Fin): this
  abstract curve(c: number, points: V3[], radii: number[], o?: Fin & { seg?: number; flat?: number }): this
  abstract block(
    x: number,
    z: number,
    y0: number,
    y1: number,
    o: { w?: number; d?: number; r?: number; yaw?: number; thin?: boolean },
  ): this
  spot(_kind: SpotKind, _x: number, _y: number, _z: number, _o: Partial<Spot> & { label: string }): this {
    return this
  }
  post(_kind: Post, _x: number, _z: number, _yaw = 0): this {
    return this
  }
  lamp(_x: number, _y: number, _z: number, _color: number, _power = 1): this {
    return this
  }
  plant(_kind: string, _x: number, _z: number, _s = 1, _y?: number): this {
    return this
  }
  // Emblem of whoever holds the town, on both sides of a cloth or flat against a wall.
  emblem(_x: number, _y: number, _z: number, _size: number, _yaw = 0, _both = false): this {
    return this
  }
}
export class SolidKit extends Kit {
  solids: Solid[] = []
  spots: Spot[] = []
  posts: { kind: Post; x: number; y: number; z: number; yaw: number }[] = []
  plants: { kind: string; x: number; z: number; s: number; y?: number }[] = []
  box(_c: number, x: number, y: number, z: number, w: number, h: number, d = w, o?: Fin) {
    return o?.solid ? this.block(x, z, y - h / 2, y + h / 2, { w, d, yaw: o.rot?.[1], thin: o.thin }) : this
  }
  tube(_c: number, x: number, y: number, z: number, w: number, h: number, _d = w, o?: Fin) {
    return o?.solid
      ? this.block(x, z, y - h / 2, y + h / 2, { r: (w / 2) * Math.max(1, (o.top ?? 0.5) * 2), thin: o.thin })
      : this
  }
  ball(_c: number, x: number, y: number, z: number, w: number, h = w, _d = w, o?: Fin) {
    return o?.solid ? this.block(x, z, y - h / 2, y + h * 0.4, { r: w * 0.44 }) : this
  }
  dome() {
    return this
  }
  cone(_c: number, x: number, y: number, z: number, w: number, h: number, _d = w, o?: Fin) {
    return o?.solid ? this.block(x, z, y - h / 2, y + h * 0.25, { r: w * 0.36 }) : this
  }
  gem(...a: Dim) {
    return this.ball(...a)
  }
  ring() {
    return this
  }
  limb() {
    return this
  }
  curve() {
    return this
  }
  block(
    x: number,
    z: number,
    y0: number,
    y1: number,
    o: { w?: number; d?: number; r?: number; yaw?: number; thin?: boolean },
  ) {
    if (this.tilted) return this
    const [wx, wz] = this.world(x, z),
      s: Solid = { x: wx, z: wz, y0: this.y + y0, y1: this.y + y1 }
    if (o.r) s.r = o.r
    else {
      s.w = o.w
      s.d = o.d
      s.yaw = this.yaw + (o.yaw ?? 0)
    }
    if (o.thin) s.thin = true
    this.solids.push(s)
    return this
  }
  spot(kind: SpotKind, x: number, y: number, z: number, o: Partial<Spot> & { label: string }) {
    const [wx, wz] = this.world(x, z)
    this.spots.push({ id: '', r: 2.6, ...o, kind, x: wx, y: this.y + y, z: wz, yaw: this.yaw + (o.yaw ?? 0) })
    return this
  }
  post(kind: Post, x: number, z: number, yaw = 0) {
    const [wx, wz] = this.world(x, z)
    this.posts.push({ kind, x: wx, y: this.y, z: wz, yaw: this.yaw + yaw })
    return this
  }
  plant(kind: string, x: number, z: number, s = 1, y?: number) {
    const [wx, wz] = this.world(x, z)
    this.plants.push({ kind, x: wx, z: wz, s, y: y === undefined ? y : this.y + y })
    return this
  }
}
// Yaw that looks from one point to another. 0 looks along -z.
export const face = (fx: number, fz: number, tx: number, tz: number) => Math.atan2(fx - tx, fz - tz)

// ---- Reusable pieces ----
export type Door = { side: 0 | 1 | 2 | 3; off?: number; w?: number; h?: number } // 0 front -z, 1 right +x, 2 back, 3 left
export type Skin = {
  wall: number
  wall2: number
  trim: number
  roof: number
  floor: number
  glow: number
  fin?: Fin
}
// Four walls with door openings, a floor slab and a ceiling you can stand on.
export function room(
  k: Kit,
  w: number,
  d: number,
  h: number,
  s: Skin,
  doors: Door[],
  o: { t?: number; roof?: boolean; windows?: boolean } = {},
) {
  const t = o.t ?? 0.35,
    f: Fin = { rough: 0.82, bevel: 0.05, ...s.fin }
  k.box(s.floor, 0, 0.03, 0, w - 0.1, 0.16, d - 0.1, { rough: 0.7 })
  for (const side of [0, 1, 2, 3] as const) {
    const along = side % 2 ? d : w - t, // corners overlap, so no light leaks in
      door = doors.find((q) => q.side === side)
    k.at(
      [0, w / 2 - t / 2, 0, -w / 2 + t / 2][side],
      0,
      [-d / 2 + t / 2, 0, d / 2 - t / 2, 0][side],
      [0, -Math.PI / 2, Math.PI, Math.PI / 2][side],
      () => {
        const wall = (a: number, b: number, y0: number, y1: number) => {
          if (b - a > 0.05)
            k.box(s.wall, (a + b) / 2, (y0 + y1) / 2, 0, b - a, y1 - y0, t, { ...f, solid: true })
        }
        if (!door) {
          wall(-along / 2, along / 2, -0.6, h)
          if (o.windows !== false)
            k.fine(() => {
              const n = Math.max(1, Math.floor(along / 3.4))
              for (let i = 0; i < n; i++) {
                const x = ((i + 0.5) / n - 0.5) * along
                k.box(s.trim, x, h * 0.58, -t / 2 - 0.02, 1.34, h * 0.36, 0.14, { rough: 0.5, metal: 0.3 })
                  .box(s.glow, x, h * 0.58, -t / 2 - 0.07, 1.08, h * 0.28, 0.08, { rough: 0.25, glow: 0.7 })
                  .box(s.trim, x, h * 0.58, -t / 2 - 0.1, 0.07, h * 0.3, 0.08, { rough: 0.5 })
                  .box(s.trim, x, h * 0.38, -t / 2 - 0.16, 1.6, 0.1, 0.3, { rough: 0.6 })
              }
            })
          return
        }
        const dw = door.w ?? 2.6,
          dh = door.h ?? 2.7,
          at = door.off ?? 0
        wall(-along / 2, at - dw / 2, -0.6, h)
        wall(at + dw / 2, along / 2, -0.6, h)
        wall(at - dw / 2, at + dw / 2, dh, h)
        for (const q of [-1, 1])
          k.box(s.trim, at + q * (dw / 2 + 0.06), dh / 2, 0, 0.24, dh + 0.1, t + 0.28, {
            rough: 0.5,
            metal: 0.35,
          })
        k.box(s.trim, at, dh + 0.1, 0, dw + 0.5, 0.26, t + 0.36, { rough: 0.5, metal: 0.35 })
        k.box(s.glow, at, dh - 0.06, 0, dw - 0.1, 0.05, t, { glow: 2.2 })
      },
    )
  }
  if (o.roof !== false)
    k.box(s.roof, 0, h + 0.14, 0, w + 0.3, 0.3, d + 0.3, { rough: 0.85, solid: true, ...s.fin })
}
// Round wall made of straight panels with one opening.
export function drum(
  k: Kit,
  r: number,
  h: number,
  s: Skin,
  doorW = 2.8,
  o: { n?: number; dome?: number; lean?: number; roof?: boolean } = {},
) {
  const n = o.n ?? 24,
    f: Fin = { rough: 0.9, bevel: 0.06, ...s.fin },
    gap = Math.max(2, Math.round((doorW / (2 * Math.PI * r)) * n)),
    len = 2 * r * Math.tan(Math.PI / n) + 0.14
  k.tube(s.floor, 0, 0.03, 0, r * 2, 0.16, r * 2, { rough: 0.75, sides: n })
  for (let i = 0; i < n; i++) {
    const a = ((i + (gap % 2 ? 0 : 0.5)) / n) * Math.PI * 2,
      away = Math.min(a, Math.PI * 2 - a) / ((Math.PI * 2) / n)
    k.at(-Math.sin(a) * r, 0, -Math.cos(a) * r, a, () => {
      if (away < gap / 2 - 0.01) {
        if (h > 2.9)
          k.box(s.wall, 0, (h + 2.7) / 2, 0, len, h - 2.7, 0.5, f).block(0, 0, 2.7, h, { w: len, d: 0.5 })
        k.box(s.glow, 0, 2.66, 0, len, 0.06, 0.4, { glow: 2 })
        return
      }
      k.box(s.wall, 0, h / 2 - 0.3, 0, len, h + 0.6, 0.5, { ...f, solid: true })
      if (i % 3 === 0 && away > gap / 2 + 1)
        k.fine(() => {
          k.box(s.trim, 0, h * 0.6, -0.24, 0.95, h * 0.3, 0.12, { rough: 0.6 }).box(
            s.glow,
            0,
            h * 0.6,
            -0.3,
            0.68,
            h * 0.21,
            0.06,
            { glow: 0.9, rough: 0.3 },
          )
        })
    })
  }
  const edge = (gap / n) * Math.PI
  for (const q of [-1, 1])
    k.tube(s.trim, -Math.sin(q * edge) * r, 1.35, -Math.cos(q * edge) * r, 0.42, 3, 0.42, {
      rough: 0.7,
      solid: true,
    })
  if (o.roof !== false) {
    k.tube(s.trim, 0, h + 0.1, 0, r * 2 + 0.9, 0.34, r * 2 + 0.9, { rough: 0.8, sides: 24 })
    if (o.dome)
      k.dome(s.roof, 0, h + 0.2, 0, r * 2 + 0.3, r * 2 * o.dome, r * 2 + 0.3, { rough: 0.88, ...s.fin })
    k.block(0, 0, h - 0.05, h + 0.2 + (o.dome ?? 0) * r * 0.75, { r: r * 0.95 })
  }
}
// Steps rise along -z from y 0. Every step is solid down to the ground.
export function stairs(
  k: Kit,
  x: number,
  z: number,
  w: number,
  rise: number,
  color: number,
  o: { run?: number; rails?: number; base?: number } = {},
) {
  const n = Math.max(1, Math.ceil(Math.abs(rise) / 0.36)),
    h = rise / n,
    run = o.run ?? 0.62,
    low = o.base ?? -0.4
  for (let i = 0; i < n; i++) {
    const y = h * (i + 1)
    k.box(
      color,
      x,
      (y + Math.max(low, y - 2.4)) / 2,
      z - i * run,
      w,
      y - Math.max(low, y - 2.4),
      run + 0.06,
      { rough: 0.85 },
    )
    k.block(x, z - i * run, low, y, { w, d: run + 0.06 })
  }
  if (o.rails !== undefined)
    for (const q of [-1, 1])
      k.limb(o.rails, [x + q * (w / 2), 1, z + 0.3], [x + q * (w / 2), rise + 1, z - n * run], 0.05, 0.05, {
        metal: 0.6,
        rough: 0.4,
        sides: 6,
        plain: true,
      })
  return n * run
}
export function rail(
  k: Kit,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  y: number,
  c: number,
  glow?: number,
) {
  const len = Math.hypot(bx - ax, bz - az),
    n = Math.max(1, Math.round(len / 2.4))
  k.at((ax + bx) / 2, y, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax), () => {
    k.box(c, 0, 1.02, 0, len, 0.08, 0.1, { metal: 0.5, rough: 0.45 }).box(c, 0, 0.55, 0, len, 0.05, 0.06, {
      metal: 0.5,
      rough: 0.45,
    })
    for (let i = 0; i <= n; i++)
      k.box(c, (i / n - 0.5) * len, 0.5, 0, 0.09, 1, 0.12, { metal: 0.5, rough: 0.45 })
    if (glow) k.box(glow, 0, 0.06, 0, len, 0.05, 0.12, { glow: 1.6 })
    k.block(0, 0, 0, 1.06, { w: len, d: 0.16, thin: true })
  })
}
export const colors = {
  steel: 0x8b949c,
  dark: 0x2b2f35,
  black: 0x15171a,
  rust: 0x8a5233,
  wood: 0x7a5638,
  warm: 0xffc27a,
  cold: 0x9fd8ff,
  red: 0xff4a30,
  cloth: [0xc4563a, 0xd9a441, 0x3f7f8c, 0x8c4a6b, 0x6f8f4a],
}
export function lampPost(k: Kit, x: number, z: number, glow: number, c = colors.dark, h = 3.6) {
  k.at(x, k.ground(x, z), z, 0, () => {
    k.tube(c, 0, 0.15, 0, 0.5, 0.3, 0.5, { metal: 0.4 })
      .tube(c, 0, h / 2, 0, 0.13, h, 0.13, { metal: 0.6, rough: 0.4, solid: true, sides: 8 })
      .box(c, 0, h, 0, 0.5, 0.12, 0.5, { metal: 0.5 })
      .tube(glow, 0, h - 0.26, 0, 0.26, 0.4, 0.26, { glow: 3, sides: 10 })
      .lamp(0, h - 0.5, 0, glow)
  })
}
export function crates(
  k: Kit,
  x: number,
  z: number,
  n: number,
  r: () => number,
  palette = [0x6f7a62, 0x8a6a42, 0x5b6670],
) {
  const y = k.ground(x, z)
  for (let i = 0; i < n; i++) {
    const s = 0.8 + r() * 0.5,
      cx = x + (i % 2) * 1.35 + r() * 0.15,
      cz = z + Math.floor(i / 2) * 1.3,
      c = palette[Math.floor(r() * palette.length)]
    k.at(cx, y, cz, r() * 0.3, () => {
      k.box(c, 0, s / 2, 0, s, s, s, { rough: 0.7, solid: true, bevel: 0.05 })
      k.fine(() => {
        for (const q of [-1, 1])
          k.box(colors.dark, 0, s * 0.5, q * s * 0.36, s + 0.05, s + 0.03, 0.09, { metal: 0.4, rough: 0.5 })
        k.box(colors.warm, 0, s * 0.62, -s / 2 - 0.02, s * 0.22, 0.07, 0.03, { glow: 1.4 })
      })
      if (i % 3 === 0 && r() > 0.3)
        k.box(c, 0.05, s * 1.36, 0, s * 0.7, s * 0.7, s * 0.7, { rough: 0.7, solid: true, rot: [0, 0.4, 0] })
    })
  }
}
export function barrels(k: Kit, x: number, z: number, n: number, c: number) {
  for (let i = 0; i < n; i++) {
    const bx = x + (i % 3) * 0.85,
      bz = z + Math.floor(i / 3) * 0.85 + (i % 2) * 0.1,
      y = k.ground(bx, bz)
    k.tube(c, bx, y + 0.55, bz, 0.72, 1.1, 0.72, { rough: 0.5, metal: 0.4, solid: true, sides: 14 })
    k.fine(() => {
      for (const q of [0.2, 0.55, 0.9])
        k.tube(colors.dark, bx, y + q, bz, 0.77, 0.06, 0.77, { metal: 0.6, rough: 0.4 })
    })
  }
}
