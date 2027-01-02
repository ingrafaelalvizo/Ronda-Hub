// Skeleton, part builder and skinning for characters. Parts are sculpted around their joint, then merged into one mesh.
import * as T from 'three'
import { Clay, type Finish } from '../galaxykeepers/clay'
import { on, Skin, strap, sweep, type Loft, type Ring } from '../galaxykeepers/sculpt'
import { slot } from './matter'
import { colorSlots, type ColorSlot } from './look'

export type P3 = [number, number, number]
export type { Ring, Finish }
// Bones are siblings in model space, so a wide chest never stretches the arms.
export const names = [
  'hips',
  'waist',
  'chest',
  'head',
  'armL',
  'foreL',
  'handL',
  'armR',
  'foreR',
  'handR',
  'thighL',
  'shinL',
  'footL',
  'thighR',
  'shinR',
  'footR',
  'cape1',
  'cape2',
  'cape3',
  'tail1',
  'tail2',
  'weapR',
  'weapL',
  'lids',
  'curlL',
  'tipL',
  'curlR',
  'tipR',
  'helm', // a helmet in the hand or on the belt
] as const
export type BoneName = (typeof names)[number]
export const B = Object.fromEntries(names.map((n, i) => [n, i])) as Record<BoneName, number>
export const body = {
  hip: 0.935,
  hipX: 0.092,
  thigh: 0.425,
  shin: 0.42,
  ankle: 0.09,
  waist: 1.05,
  chest: 1.2,
  shoulder: 1.432,
  shoulderX: 0.196,
  upper: 0.285,
  fore: 0.255,
  neck: 1.535,
  grip: 0.082,
}
const armX = body.shoulderX,
  elbow = body.shoulder - body.upper,
  wrist = elbow - body.fore,
  knee = body.hip - body.thigh
export const eyeAt: P3 = [0, 0.124, -0.07]
export const bind: Record<BoneName, P3> = {
  hips: [0, body.hip, 0],
  waist: [0, body.waist, 0],
  chest: [0, body.chest, 0],
  head: [0, body.neck, 0],
  armL: [-armX, body.shoulder, 0],
  foreL: [-armX, elbow, 0],
  handL: [-armX, wrist, 0],
  armR: [armX, body.shoulder, 0],
  foreR: [armX, elbow, 0],
  handR: [armX, wrist, 0],
  thighL: [-body.hipX, body.hip, 0],
  shinL: [-body.hipX, knee, 0],
  footL: [-body.hipX, body.ankle, 0],
  thighR: [body.hipX, body.hip, 0],
  shinR: [body.hipX, knee, 0],
  footR: [body.hipX, body.ankle, 0],
  cape1: [0, 1.4, 0.13],
  cape2: [0, 1.0, 0.15],
  cape3: [0, 0.58, 0.17],
  tail1: [0, body.neck + 0.06, 0.05],
  tail2: [0, body.neck - 0.17, 0.08],
  weapR: [0, 0, 0],
  weapL: [0, 0, 0],
  lids: [0, body.neck + eyeAt[1], eyeAt[2]],
  curlL: [-armX, wrist - 0.088, 0],
  tipL: [-armX, wrist - 0.128, 0],
  curlR: [armX, wrist - 0.088, 0],
  tipR: [armX, wrist - 0.128, 0],
  helm: [0, body.neck, 0],
}
export const ink = Object.fromEntries(
  colorSlots.map((n, i) => [n, (shade = 1) => slot(i + 1, shade)]),
) as Record<ColorSlot, (shade?: number) => number>
export const mat = {
  cloth: { rough: 0.92 },
  leather: { rough: 0.55 },
  plate: { rough: 0.38, metal: 0.05 },
  steel: { rough: 0.32, metal: 0.85 },
  rubber: { rough: 0.7 },
  skin: { rough: 0.55 },
  glass: { rough: 0.08, metal: 0.5 },
} satisfies Record<string, Finish>

export type Mode = 'hard' | 'soft' | 'torso' | 'skirt' | 'cape' | 'tail' | 'finger' | 'mantle'
const ss = T.MathUtils.smoothstep
type Weight = (x: number, y: number, z: number, out: number[]) => void // pairs of bone and weight, in model space
const pair = (out: number[], a: number, b: number, k: number) => void out.push(a, 1 - k, b, k)
function weights(bone: BoneName, mode: Mode): Weight {
  const own = B[bone],
    side = bone.endsWith('R') ? 'R' : 'L'
  if (mode === 'torso')
    return (_x, y, _z, o) => {
      const a = ss(y, 0.96, 1.1),
        b = ss(y, 1.1, 1.28)
      o.push(B.hips, 1 - a, B.waist, a * (1 - b), B.chest, a * b)
    }
  if (mode === 'skirt')
    return (x, y, _z, o) => {
      const k = 1 - ss(y, 0.68, 0.96),
        right = ss(x, -0.1, 0.1),
        low = (1 - ss(y, 0.18, 0.56)) * 0.55
      const near = right > 0.5 ? B.shinR : B.shinL
      o.push(
        B.hips,
        1 - k * 0.92,
        B.thighL,
        k * 0.92 * (1 - right) * (1 - low),
        B.thighR,
        k * 0.92 * right * (1 - low),
        near,
        k * 0.92 * low,
      )
    }
  if (mode === 'cape')
    return (_x, y, _z, o) => {
      const a = 1 - ss(y, 1.3, 1.45),
        b = 1 - ss(y, 0.8, 1.14),
        c = 1 - ss(y, 0.38, 0.74)
      o.push(B.chest, 1 - a, B.cape1, a * (1 - b), B.cape2, a * b * (1 - c), B.cape3, a * b * c)
    }
  // Ponchos and shoulder capes ride on the chest and lift a little with the arms.
  if (mode === 'mantle')
    return (x, y, z, o) => {
      const reach = ss(Math.abs(x), 0.13, 0.27) * (1 - ss(y, 1.38, 1.5)) * 0.5,
        fall = (1 - ss(y, 0.95, 1.3)) * ss(z, -0.02, 0.1) * (1 - reach)
      o.push(B.chest, 1 - reach - fall, x > 0 ? B.armR : B.armL, reach, B.cape1, fall)
    }
  if (mode === 'tail')
    return (_x, y, _z, o) => {
      const d = body.neck - y,
        a = ss(d, -0.1, 0.06),
        b = ss(d, 0.06, 0.28)
      o.push(B.head, 1 - a, B.tail1, a * (1 - b), B.tail2, a * b)
    }
  if (mode === 'finger')
    return (_x, y, _z, o) => {
      const d = bind[bone][1] - y,
        a = ss(d, 0.072, 0.1),
        b = ss(d, 0.112, 0.14)
      o.push(own, 1 - a, side === 'R' ? B.curlR : B.curlL, a * (1 - b), side === 'R' ? B.tipR : B.tipL, a * b)
    }
  if (mode === 'soft') {
    const at = (n: string) => B[(n + side) as BoneName]
    if (bone.startsWith('arm'))
      return (_x, y, _z, o) => pair(o, own, at('fore'), 1 - ss(y, elbow - 0.055, elbow + 0.055))
    if (bone.startsWith('fore'))
      return (_x, y, _z, o) => {
        const up = ss(y, elbow - 0.055, elbow + 0.055),
          low = (1 - ss(y, wrist - 0.02, wrist + 0.035)) * 0.8
        o.push(own, 1 - up - low, at('arm'), up, at('hand'), low)
      }
    if (bone.startsWith('thigh'))
      return (_x, y, _z, o) => {
        const up = ss(y, body.hip - 0.09, body.hip + 0.07) * 0.75,
          low = 1 - ss(y, knee - 0.07, knee + 0.07)
        o.push(own, 1 - up - low, B.hips, up, at('shin'), low)
      }
    if (bone.startsWith('shin'))
      return (_x, y, _z, o) => {
        const up = ss(y, knee - 0.07, knee + 0.07),
          low = 1 - ss(y, body.ankle - 0.03, body.ankle + 0.05)
        o.push(own, 1 - up - low, at('thigh'), up, at('foot'), low)
      }
  }
  return (_x, _y, _z, o) => void o.push(own, 1)
}
// ---- Lofts ---- Like the shared loft, with cheaper caps and shells without an inside where nobody can see it.
type Full = Required<Ring>
// tight: lies on something, so the inside is never drawn. hang: loose cloth that keeps its inside even in the distance version.
export type Cloth = Loft & { tight?: boolean; hang?: boolean }
const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
function between(r: Ring[], i: number, t: number): Full {
  const g = (n: number) => r[Math.max(0, Math.min(r.length - 1, n))],
    f = (k: keyof Full, e = 0) =>
      spline(g(i - 1)[k] ?? e, g(i)[k] ?? e, g(i + 1)[k] ?? e, g(i + 2)[k] ?? e, t)
  return {
    y: f('y'),
    w: Math.max(5e-4, f('w')),
    d: Math.max(5e-4, f('d')),
    x: f('x'),
    z: f('z'),
    n: Math.max(1.5, f('n', 2)),
  }
}
function spot(r: Full, a: number, off: number): P3 {
  const s = Math.sin(a),
    c = -Math.cos(a),
    p = 2 / r.n
  return [
    r.x + Math.sign(s) * Math.abs(s) ** p * (r.w + off),
    r.y,
    r.z + Math.sign(c) * Math.abs(c) ** p * (r.d + off),
  ]
}
function wrap(
  clay: Clay,
  keys: Ring[],
  o: Cloth,
  seg: number,
  sub: number,
  lite: boolean,
  at?: P3,
  rot?: P3,
) {
  const rings: Full[] = [],
    steps = lite ? 2 : 3
  for (let i = 0; i < keys.length - 1; i++)
    for (let k = 0; k < sub; k++) rings.push(between(keys, i, k / sub))
  rings.push(between(keys, keys.length - 1, 0))
  const cap = (r: Full, way: number, share: number) =>
    Array.from({ length: steps }, (_, i): Full => {
      const u = ((i + 1) / steps) * 1.5708
      return {
        ...r,
        y: r.y + way * Math.sin(u) * Math.min(r.w, r.d) * share,
        w: Math.max(4e-4, r.w * Math.cos(u)),
        d: Math.max(4e-4, r.d * Math.cos(u)),
      }
    })
  const way = Math.sign(keys[keys.length - 1].y - keys[0].y) || 1,
    [low, high] = o.round ?? [0, 0]
  if (high) rings.push(...cap(rings[rings.length - 1], way, high))
  if (low) rings.unshift(...cap(rings[0], -way, low).reverse())
  const k = new Skin(),
    [a0, a1] = o.open ?? [0, Math.PI * 2],
    loop = o.open && a1 - a0 > 6.28, // a full turn with thickness: cuffs, hems and rims
    n = o.open && !loop ? seg + 1 : seg,
    last = rings.length - 1
  const row = (r: Full, j: number, inset: number) => {
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / seg,
        t = j / last
      k.add(
        ...spot(r, a, (o.bump?.(a, r.y, t) ?? 0) - inset),
        typeof o.color === 'number' ? o.color : o.color(a, r.y, t),
        o,
      )
    }
  }
  const sheet = (inset: number, flip: boolean) => {
    const from = k.p.length / 3
    rings.forEach((r, j) => row(r, j, inset))
    for (let j = 0; j < last; j++)
      for (let i = 0; i < seg; i++) {
        const a = from + j * n + i,
          b = from + j * n + ((i + 1) % n)
        k.quad(a, b, b + n, a + n, flip !== way > 0)
      }
    return from
  }
  sheet(0, false)
  if (o.open) {
    // Edges get their own corners, so the rim stays sharp.
    const thick = o.thick ?? 0.012,
      down = way < 0
    if (o.hang || (!o.tight && !lite)) sheet(thick, true)
    const edge = (list: [Full, number, number][], flip: boolean) => {
      const from = k.p.length / 3
      for (const [r, a, j] of list) {
        const t = j / last,
          c = typeof o.color === 'number' ? o.color : o.color(a, r.y, t),
          b = o.bump?.(a, r.y, t) ?? 0
        k.add(...spot(r, a, b), c, o)
        k.add(...spot(r, a, b - thick), c, o)
      }
      for (let i = 0; i < list.length - 1; i++)
        k.quad(from + i * 2, from + i * 2 + 2, from + i * 2 + 3, from + i * 2 + 1, flip)
    }
    const turn = Array.from({ length: seg + 1 }, (_, i) => a0 + ((a1 - a0) * i) / seg)
    if (!low)
      edge(
        turn.map((a) => [rings[0], a, 0]),
        !down,
      )
    if (!high)
      edge(
        turn.map((a) => [rings[last], a, last]),
        down,
      )
    if (!loop) {
      edge(
        rings.map((r, j) => [r, a0, j]),
        down,
      )
      edge(
        rings.map((r, j) => [r, a1, j]),
        !down,
      )
    }
  }
  k.into(clay, at, rot)
}
const plain = { box: new T.BoxGeometry(1, 1, 1), tubes: new Map<number, T.BufferGeometry>() }
const pipe = (top: number) => {
  let g = plain.tubes.get(top)
  if (!g) plain.tubes.set(top, (g = new T.CylinderGeometry(top, 0.5, 1, 6, 1)))
  return g
}
const beads = [new T.SphereGeometry(0.5, 5, 4), new T.SphereGeometry(0.5, 8, 5)]
const studs = [new T.SphereGeometry(0.5, 7, 5), new T.SphereGeometry(0.5, 11, 7)]
const spheres = [new T.SphereGeometry(0.5, 7, 5), new T.SphereGeometry(0.5, 14, 10)]
const domes = [
  new T.SphereGeometry(0.5, 9, 3, 0, 6.2832, 0, Math.PI / 2),
  new T.SphereGeometry(0.5, 22, 8, 0, 6.2832, 0, Math.PI / 2),
]
// A palette slot is a ratio between channels, so a face that blends two slots would show a third one in between.
// Faces on such an edge get corners of their own in a single color. Quads stay whole, which keeps the edge straight.
function crisp(g: T.BufferGeometry) {
  const c = g.getAttribute('color').array,
    ix = g.index!.array,
    key = (v: number) => {
      const g = c[v * 3 + 1] / (c[v * 3] + 1e-6),
        b = c[v * 3 + 2] / (c[v * 3] + 1e-6)
      return g < 0.0045 && b < 0.0045 ? Math.round(b * 3295) : 99 // 99 is a plain color
    }
  const extra: number[] = [], // source corner, then the corner that gives the color
    index = Array.from(ix),
    base = c.length / 3
  for (let i = 0; i < ix.length; i += 3) {
    const quad =
        i + 5 < ix.length && ix[i] === ix[i + 3] && (ix[i + 2] === ix[i + 4] || ix[i + 1] === ix[i + 5]),
      n = quad ? 6 : 3,
      k = key(ix[i])
    let mixed = false
    for (let j = 1; j < n; j++) if (key(ix[i + j]) !== k) mixed = true
    if (mixed) {
      const seen = new Map<number, number>()
      for (let j = 0; j < n; j++) {
        const v = ix[i + j]
        let at = seen.get(v)
        if (at === undefined) {
          seen.set(v, (at = base + extra.length / 2))
          extra.push(v, ix[i])
        }
        index[i + j] = at
      }
    }
    i += n - 3
  }
  if (!extra.length) return g
  const out = new T.BufferGeometry()
  for (const name of ['position', 'normal', 'color', 'surf']) {
    const from = g.getAttribute(name).array as Float32Array,
      to = new Float32Array(from.length + (extra.length / 2) * 3)
    to.set(from)
    for (let i = 0; i < extra.length; i += 2) {
      const v = extra[i + (name === 'color' ? 1 : 0)] * 3
      to.set(from.subarray(v, v + 3), from.length + (i / 2) * 3)
    }
    out.setAttribute(name, new T.BufferAttribute(to, 3))
  }
  out.setIndex(index)
  g.dispose()
  return out
}
// Draws into one Clay per joint and joint mode. `lite` cuts segments for crowds.
export class Kit {
  private bins = new Map<string, { bone: BoneName; mode: Mode; clay: Clay }>()
  c = new Clay()
  s = 1 // side while drawing a limb
  pivot: P3 = [0, body.neck + eyeAt[1], eyeAt[2]] // where the eyelids turn
  constructor(public lite = false) {
    this.to('hips')
  }
  // Coordinates are relative to the joint, except for torso, skirt, cape and mantle, which use model space.
  to(bone: BoneName, mode: Mode = 'hard') {
    const key = bone + mode
    let bin = this.bins.get(key)
    if (!bin) this.bins.set(key, (bin = { bone, mode, clay: new Clay() }))
    this.c = bin.clay
    this.s = bone.endsWith('L') ? -1 : 1
    return this
  }
  at(x: number, y: number, z: number, rx: number, ry: number, rz: number, draw: () => void, scale = 1) {
    this.c.at(x, y, z, rx, ry, rz, draw, scale)
    return this
  }
  loft(rings: Ring[], o: Cloth, at?: P3, rot?: P3) {
    const seg = o.seg ?? 20
    if (this.lite)
      wrap(
        this.c,
        rings,
        { ...o, round: o.round && rings[0].w + rings[rings.length - 1].w > 0.05 ? o.round : undefined },
        Math.max(o.open && seg < 12 ? 2 : 6, Math.round(seg * 0.34)),
        1,
        true,
        at,
        rot,
      )
    else
      wrap(this.c, rings, o, Math.max(Math.min(seg, 10), Math.round(seg * 0.67)), o.sub ?? 2, false, at, rot)
    return this
  }
  // A raised plate on a surface. Its lower and upper edges follow the angle, so outlines can sweep and dip.
  plate(
    on_: Ring[],
    a0: number,
    a1: number,
    low: (a: number) => number,
    high: (a: number) => number,
    off: number,
    color: number | ((a: number, v: number) => number),
    o: Finish & { seg?: number; rows?: number; bump?: (a: number, v: number) => number; deep?: number } = {},
  ) {
    if (a1 < a0) [a0, a1] = [a1, a0]
    const seg = this.lite ? Math.max(2, Math.round((o.seg ?? 12) * 0.4)) : (o.seg ?? 12),
      rows = this.lite ? 1 : (o.rows ?? 2),
      k = new Skin(),
      deep = o.deep ?? off + 0.004
    const point = (a: number, v: number, out: number) =>
      k.add(
        ...on(on_, a, low(a) + (high(a) - low(a)) * v, out),
        typeof color === 'number' ? color : color(a, v),
        o,
      )
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= seg; i++) {
        const a = a0 + ((a1 - a0) * i) / seg
        point(a, j / rows, off + (o.bump?.(a, j / rows) ?? 0))
      }
    const n = seg + 1
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < seg; i++)
        k.quad(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i, true)
    const edge = (list: [number, number][], flip: boolean) => {
      const from = k.p.length / 3
      for (const [a, v] of list) {
        const b = o.bump?.(a, v) ?? 0
        point(a, v, off + b)
        point(a, v, off + b - deep)
      }
      for (let i = 0; i < list.length - 1; i++)
        k.quad(from + i * 2, from + i * 2 + 2, from + i * 2 + 3, from + i * 2 + 1, flip)
    }
    const along = Array.from({ length: n }, (_, i) => a0 + ((a1 - a0) * i) / seg),
      tall = Array.from({ length: rows + 1 }, (_, i) => i / rows)
    edge(
      along.map((a) => [a, 0]),
      true,
    )
    edge(
      along.map((a) => [a, 1]),
      false,
    )
    edge(
      tall.map((v) => [a0, v]),
      false,
    )
    edge(
      tall.map((v) => [a1, v]),
      true,
    )
    k.into(this.c)
    return this
  }
  sweep(
    points: P3[],
    radii: number[],
    color: number | ((t: number) => number),
    o: Parameters<typeof sweep>[4] = {},
  ) {
    const seg = o.seg ?? 8
    sweep(
      this.c,
      points,
      radii,
      color,
      this.lite ? { ...o, seg: Math.max(4, Math.round(seg * 0.5)), sub: 1 } : { ...o, seg, sub: o.sub ?? 3 },
    )
    return this
  }
  strap(
    rings: Ring[],
    path: [number, number][],
    width: number,
    color: number,
    o: Parameters<typeof strap>[5] = {},
  ) {
    if (!this.lite) strap(this.c, rings, path, width, color, o)
    return this
  }
  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, o: Finish = {}) {
    // Nobody sees the bevel of a part thinner than a finger.
    if (this.lite || Math.min(w, h, d) < 0.013) this.c.mesh(plain.box, color, x, y, z, w, h, d, o)
    else this.c.box(color, x, y, z, w, h, d, { bevel: 0.006, ...o })
    return this
  }
  // A box without bevels, for small marks and slots.
  slab(color: number, x: number, y: number, z: number, w: number, h: number, d: number, o: Finish = {}) {
    this.c.mesh(plain.box, color, x, y, z, w, h, d, o)
    return this
  }
  ball(color: number, x: number, y: number, z: number, w: number, h = w, d = w, o: Finish = {}) {
    // Rivets and studs never need a fine sphere.
    const big = Math.max(w, h, d),
      set = big < 0.028 ? beads : big < 0.06 ? studs : spheres
    this.c.mesh(set[this.lite ? 0 : 1], color, x, y, z, w, h, d, o)
    return this
  }
  bead(color: number, x: number, y: number, z: number, w: number, o: Finish = {}, tall = 1) {
    this.c.mesh(beads[this.lite ? 0 : 1], color, x, y, z, w, w * tall, w, o)
    return this
  }
  dome(color: number, x: number, y: number, z: number, w: number, h = w, d = w, o: Finish = {}) {
    this.c.mesh(domes[this.lite ? 0 : 1], color, x, y, z, w, h, d, o)
    return this
  }
  tube(color: number, x: number, y: number, z: number, w: number, h: number, d = w, o: Finish = {}) {
    if (this.lite) this.c.mesh(pipe(o.top ?? 0.5), color, x, y, z, w, h, d, o)
    else this.c.tube(color, x, y, z, w, h, d, { bevel: 0.004, ...o, sides: o.sides ?? 12 })
    return this
  }
  ring(color: number, x: number, y: number, z: number, r: number, t: number, o: Finish = {}) {
    const g = new T.TorusGeometry(r, t, this.lite ? 4 : t < 0.006 ? 5 : 7, this.lite ? 9 : r < 0.04 ? 14 : 22)
    this.c.mesh(g, color, x, y, z, 1, 1, 1, o)
    g.dispose()
    return this
  }
  shape(g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0, o: Finish = {}) {
    this.c.mesh(g, color, x, y, z, 1, 1, 1, o)
    g.dispose()
    return this
  }
  // Skip small details in the distance version.
  fine(draw: () => void) {
    if (!this.lite) draw()
    return this
  }
  build() {
    const parts = [...this.bins.values()]
      .filter((b) => !b.clay.empty)
      .map((b) => ({ ...b, g: crisp(b.clay.build()) }))
    let corners = 0,
      size = 0
    for (const { g } of parts) {
      corners += g.getAttribute('position').count
      size += g.index!.count
    }
    const data = {
      position: new Float32Array(corners * 3),
      normal: new Float32Array(corners * 3),
      color: new Float32Array(corners * 3),
      surf: new Float32Array(corners * 3),
    }
    const joint = new Uint8Array(corners * 4),
      share = new Float32Array(corners * 4),
      index = corners > 65535 ? new Uint32Array(size) : new Uint16Array(size)
    let v = 0,
      n = 0
    const w: number[] = []
    for (const { bone, mode, g } of parts) {
      const world = mode === 'torso' || mode === 'skirt' || mode === 'cape' || mode === 'mantle',
        [x, y, z] = world ? [0, 0, 0] : bone === 'lids' ? this.pivot : bind[bone],
        put = weights(bone, mode),
        count = g.getAttribute('position').count
      for (const k of ['position', 'normal', 'color', 'surf'] as const)
        data[k].set(g.getAttribute(k).array as Float32Array, v * 3)
      for (let i = v; i < v + count; i++) {
        const p = data.position
        p[i * 3] += x
        p[i * 3 + 1] += y
        p[i * 3 + 2] += z
        w.length = 0
        put(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], w)
        let sum = 0
        for (let j = 1; j < w.length; j += 2) sum += w[j]
        for (let j = 0; j < 4 && j * 2 < w.length; j++) {
          joint[i * 4 + j] = w[j * 2]
          share[i * 4 + j] = w[j * 2 + 1] / sum
        }
      }
      const from = g.index!.array
      for (let i = 0; i < from.length; i++) index[n + i] = from[i] + v
      n += from.length
      v += count
      g.dispose()
    }
    const out = new T.BufferGeometry()
    for (const k of ['position', 'normal', 'color', 'surf'] as const)
      out.setAttribute(k, new T.BufferAttribute(data[k], 3))
    out.setAttribute('skinIndex', new T.BufferAttribute(joint, 4))
    out.setAttribute('skinWeight', new T.BufferAttribute(share, 4))
    out.setIndex(new T.BufferAttribute(index, 1))
    out.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 2.2)
    return out
  }
}
// Flat emblem wrapped onto a loft. Shapes are polygons in a unit square.
export function emblem(
  k: Kit,
  rings: Ring[],
  shapes: [number, number][][],
  x: number,
  y: number,
  size: number,
  color: number,
  o: Finish & { back?: boolean; off?: number } = {},
) {
  for (const s of shapes) {
    const g = new T.ShapeGeometry(new T.Shape(s.map(([u, v]) => new T.Vector2(u, v)))),
      p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const X = x + p.getX(i) * size,
        Y = y + p.getY(i) * size
      let lo = -1.5,
        hi = 1.5
      for (let n = 0; n < 14; n++) {
        const a = (lo + hi) / 2
        if (on(rings, a, Y)[0] < X) lo = a
        else hi = a
      }
      const q = on(rings, lo, Y, o.off ?? 0.006)
      p.setXYZ(i, X, Y, q[2])
    }
    // Shapes face +z, the chest faces -z.
    const ix = g.index!
    for (let i = 0; i < ix.count; i += 3) {
      const b = ix.getX(i + 1)
      ix.setX(i + 1, ix.getX(i + 2))
      ix.setX(i + 2, b)
    }
    g.computeVertexNormals()
    k.shape(g, color, 0, 0, 0, o)
  }
}
export const grow = (r: Ring[], w: number, d = w): Ring[] => r.map((q) => ({ ...q, w: q.w + w, d: q.d + d }))
export const bell = (v: number, at: number, w: number) => Math.exp(-(((v - at) / w) ** 2))
export const lump = (a: number, at: number, w: number) =>
  Math.exp(-((Math.atan2(Math.sin(a - at), Math.cos(a - at)) / w) ** 2))
