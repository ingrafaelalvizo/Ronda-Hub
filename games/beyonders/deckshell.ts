// Turns the zones of a deck into a watertight room: walls follow the outline of all zones together, low rooms open into
// high ones under a header, and window regions are real holes. Lamps are baked into the vertices.
import * as T from 'three'
import { Clay, type Finish } from '../galaxykeepers/clay'
import { rng } from '../common/net'
import type { Deck, Zone } from './data'
import { inZone, type Pane, type Plan, type Theme } from './decks'
import type { Air, Roof } from './deckskin'
import { A, S, dark, iron, lit, soot, steel } from './shipkit'

type P = { x: number; z: number }
export type Bulb = { x: number; y: number; z: number; color: number; power: number; range: number }
type Strip = [y: number, inward: number, color: number, finish?: Finish]
export type Style = {
  wall: number
  low: number
  band: number
  rib: number
  floor: number
  inlay: number
  ceil: number
  beam: number
  lamp: number // light color
  strip: number // glowing lines
  bay: number // metres between ribs
  ribs: [width: number, depth: number]
  ambient: number
  bright?: number // all lamps, 1 when left out
  panels: number
  wear: number
  finish: Finish
  deco: string[]
  haze: number // what the air fades to
  thick: number // per metre
}
const white: Finish = { rough: 0.5, metal: 0.05 },
  metal: Finish = { rough: 0.5, metal: 0.45 },
  rust: Finish = { rough: 0.8, metal: 0.2 }
export const styles: Record<Theme, Style> = {
  republic: {
    wall: 0xb4bec7,
    low: 0x59646f,
    band: A,
    rib: 0xb2bcc6,
    floor: 0x59636d,
    inlay: 0x39424c,
    ceil: 0x707b86,
    beam: 0xc3ccd4,
    lamp: 0xe6f1ff,
    strip: 0x9fd4ff,
    bay: 1.5,
    ribs: [0.2, 0.13],
    ambient: 0.1,
    panels: 0.9,
    wear: 0.34,
    finish: white,
    deco: ['panel', 'lightbar', 'locker', 'panel', 'vent', 'readout'],
    haze: 0x141c26,
    thick: 0.012,
    bright: 0.7,
  },
  separatist: {
    wall: 0x5d626b,
    low: 0x34373d,
    band: A,
    rib: 0x3a3d44,
    floor: 0x45484f,
    inlay: 0x232529,
    ceil: 0x34373c,
    beam: 0x26282c,
    lamp: 0xffded2,
    strip: 0xff3a22,
    bay: 1.3,
    ribs: [0.24, 0.24],
    ambient: 0.1,
    panels: 0.8,
    wear: 0.45,
    finish: metal,
    deco: ['vent', 'pipes', 'panel', 'slit', 'vent', 'greeble'],
    haze: 0x180807,
    thick: 0.02,
  },
  nomad: {
    wall: 0x8c8a84,
    low: 0x4d4c49,
    band: S,
    rib: 0x63625e,
    floor: 0x4f4e4a,
    inlay: 0x2e2d2b,
    ceil: 0x66645e,
    beam: 0x42413d,
    lamp: 0xffecd2,
    strip: 0xffb45a,
    bay: 1.3,
    ribs: [0.14, 0.16],
    ambient: 0.1,
    panels: 0.8,
    wear: 0.65,
    finish: metal,
    deco: ['greeble', 'pipes', 'net', 'panel', 'locker', 'pipes'],
    haze: 0x17110a,
    thick: 0.016,
  },
  corsair: {
    wall: 0xa89f8c,
    low: 0x4a4b46,
    band: 0x8a4a26,
    rib: 0xb3a994,
    floor: 0x565756,
    inlay: 0x303233,
    ceil: 0x8b8a84,
    beam: 0x62635f,
    lamp: 0xffe2b8,
    strip: 0xffdca6,
    bay: 1.15,
    ribs: [0.3, 0.2],
    ambient: 0.1,
    bright: 0.56,
    panels: 0.7,
    wear: 0.5,
    finish: { rough: 0.75 },
    deco: ['pad', 'pad', 'readout', 'pad', 'greeble', 'pad', 'pipes'],
    haze: 0x1a1109,
    thick: 0.016,
  },
  hauler: {
    wall: 0x8f9488,
    low: 0x5b5f56,
    band: 0xd08a2c,
    rib: 0x6c7168,
    floor: 0x50534d,
    inlay: 0xb5862a,
    ceil: 0x62665e,
    beam: 0x494c46,
    lamp: 0xfff0cf,
    strip: 0xffd58a,
    bay: 1.8,
    ribs: [0.2, 0.16],
    ambient: 0.1,
    panels: 1.1,
    wear: 0.55,
    finish: metal,
    deco: ['panel', 'greeble', 'vent', 'pipes', 'locker', 'panel'],
    haze: 0x16130c,
    thick: 0.014,
  },
  concord: {
    wall: 0x9aa5ae,
    low: 0x46525e,
    band: 0x2b62b8,
    rib: 0xaab4bc,
    floor: 0x525c66,
    inlay: 0x2f5f9e,
    ceil: 0x5d6872,
    beam: 0x7b868f,
    lamp: 0xe4eeff,
    strip: 0xbfe2ff,
    bay: 4,
    ribs: [0.5, 0.34],
    ambient: 0.07,
    bright: 0.78,
    panels: 2.4,
    wear: 0.42,
    finish: { rough: 0.5, metal: 0.12 },
    deco: ['panel', 'lightbar', 'vent', 'panel', 'readout', 'pipes', 'panel', 'greeble'],
    haze: 0x101822,
    thick: 0.007,
  },
  lantern: {
    wall: 0x6b6054,
    low: 0x3f3c38,
    band: 0xa04a26,
    rib: 0x4f4a44,
    floor: 0x52504c,
    inlay: 0x2c2a28,
    ceil: 0x403d39,
    beam: 0x2e2b28,
    lamp: 0xffa858,
    strip: 0xff9a3c,
    bay: 2.6,
    ribs: [0.3, 0.3],
    ambient: 0.06,
    bright: 1.1,
    panels: 1.3,
    wear: 0.72,
    finish: rust,
    deco: ['pipes', 'greeble', 'vent', 'neon', 'panel', 'shutter', 'pipes'],
    haze: 0x1c1007,
    thick: 0.012,
  },
  synod: {
    wall: 0x484c55,
    low: 0x2c2f35,
    band: 0x8f1d18,
    rib: 0x383b42,
    floor: 0x3f4249,
    inlay: 0x7a1a16,
    ceil: 0x2c2e33,
    beam: 0x222428,
    lamp: 0xe8d8d8,
    strip: 0xff3420,
    bay: 4,
    ribs: [0.8, 0.6],
    ambient: 0.06,
    bright: 1.2,
    panels: 2.2,
    wear: 0.45,
    finish: { rough: 0.42, metal: 0.4 },
    deco: ['slit', 'panel', 'slit', 'vent', 'slit', 'greeble'],
    haze: 0x190504,
    thick: 0.009,
  },
}

// What a kind of room changes in the style of its station.
const looks: Partial<Record<Theme, Record<string, Partial<Style>>>> = {
  concord: {
    hangar: {
      wall: 0x7d8993,
      floor: 0x3e464e,
      ceil: 0x39424b,
      beam: 0x59646e,
      lamp: 0xcfe2ff,
      bay: 10,
      ribs: [1.5, 1.3],
      deco: ['panel', 'vent', 'greeble', 'panel', 'pipes'],
      wear: 0.6,
      panels: 3.4,
      thick: 0.0045,
      haze: 0x101c2b,
      finish: { rough: 0.5, metal: 0.35 },
      ambient: 0.085,
      bright: 1.75,
    },
    garden: { lamp: 0xffd9ae, strip: 0xffc98a, haze: 0x1c160f, thick: 0.01, ambient: 0.06, bright: 0.66 },
    cantina: {
      wall: 0x5f4a42,
      low: 0x33251f,
      band: 0xb0703a,
      floor: 0x3d2f29,
      inlay: 0xa0602c,
      ceil: 0x35292a,
      beam: 0x4f3c36,
      lamp: 0xffab78,
      strip: 0xff5fa2,
      deco: ['panel', 'lightbar', 'panel', 'shutter'],
      thick: 0.02,
      haze: 0x260f12,
      bright: 0.72,
    },
    med: {
      wall: 0xa9b6b6,
      low: 0x3f5f5c,
      band: 0x2fb98a,
      floor: 0x5a6867,
      inlay: 0x2f8f74,
      ceil: 0x8d9c9b,
      lamp: 0xe6fff6,
      strip: 0x3dffb4,
      wear: 0.4,
      finish: { rough: 0.3, metal: 0.05 },
      deco: ['panel', 'locker', 'readout', 'panel'],
      bright: 0.62,
      haze: 0x0c1f1b,
    },
    yard: {
      wall: 0x6d6a60,
      low: 0x3a3934,
      band: 0xd9991c,
      floor: 0x3b3b39,
      inlay: 0xd9991c,
      ceil: 0x3c3c3a,
      beam: 0x5b5950,
      lamp: 0xffe2bd,
      strip: 0xffb347,
      wear: 0.75,
      bright: 0.66,
      deco: ['greeble', 'pipes', 'vent', 'shutter'],
      haze: 0x1a140b,
      thick: 0.014,
    },
    view: {
      wall: 0x4a5564,
      low: 0x262e38,
      rib: 0x5d6a79,
      floor: 0x232a33,
      inlay: 0x2b62b8,
      ceil: 0x1f262e,
      beam: 0x3a4552,
      lamp: 0x8fbcff,
      strip: 0x58b4ff,
      deco: ['readout', 'panel', 'readout', 'slit'],
      finish: { rough: 0.35, metal: 0.4 },
      bright: 0.6,
      haze: 0x0a1424,
      wear: 0.2,
    },
    office: {
      wall: 0x58636f,
      low: 0x2c343d,
      floor: 0x343c45,
      inlay: 0xa8801e,
      ceil: 0x2f3740,
      lamp: 0xffe2b4,
      strip: 0xffc02e,
      deco: ['readout', 'panel', 'locker'],
      bright: 0.72,
    },
    shop: {
      wall: 0x5d6152,
      low: 0x33362d,
      band: 0xff6a34,
      inlay: 0xa8502c,
      floor: 0x41433b,
      ceil: 0x3a3c35,
      lamp: 0xffcfae,
      strip: 0xff6a34,
      deco: ['locker', 'vent', 'locker', 'greeble'],
      wear: 0.6,
    },
    cabin: {
      wall: 0x74697f,
      low: 0x3a3344,
      band: 0xb286ff,
      inlay: 0x7a5cb8,
      floor: 0x494253,
      ceil: 0x443d4f,
      lamp: 0xf0dcff,
      strip: 0xb286ff,
      deco: ['panel', 'locker', 'lightbar'],
      wear: 0.25,
    },
  },
  lantern: {
    hangar: {
      wall: 0x5d5347,
      floor: 0x37332e,
      ceil: 0x2a2622,
      beam: 0x453d34,
      lamp: 0xffbd80,
      bay: 9,
      ribs: [1.3, 1.2],
      panels: 2.8,
      deco: ['greeble', 'pipes', 'vent', 'shutter', 'pipes'],
      wear: 0.85,
      thick: 0.007,
      haze: 0x211307,
      ambient: 0.07,
      bright: 2,
    },
    cantina: {
      wall: 0x4b3a44,
      low: 0x2b2027,
      band: 0xff5fa2,
      floor: 0x2e262b,
      lamp: 0xff7a9a,
      strip: 0xff5fa2,
      haze: 0x240a1a,
      thick: 0.024,
      deco: ['neon', 'panel', 'neon', 'shutter', 'pipes'],
      bright: 0.95,
    },
    med: {
      wall: 0x8fa09a,
      low: 0x3f5f58,
      band: 0x3dffb4,
      floor: 0x5d6a66,
      ceil: 0x4a5552,
      lamp: 0xbfffe6,
      strip: 0x3dffb4,
      deco: ['panel', 'locker', 'pipes'],
      wear: 0.6,
      haze: 0x0c1c17,
    },
    yard: {
      wall: 0x5a4f3f,
      floor: 0x332f2a,
      lamp: 0xffc070,
      strip: 0xffb347,
      deco: ['greeble', 'pipes', 'shutter'],
      wear: 0.9,
    },
    view: {
      wall: 0x464a52,
      low: 0x272a30,
      floor: 0x2c2e33,
      ceil: 0x24262a,
      lamp: 0x7fa8d8,
      strip: 0x4ff0ff,
      haze: 0x0b121e,
      bright: 0.8,
    },
    den: {
      wall: 0x3a3136,
      floor: 0x2a2126,
      lamp: 0xff5a4a,
      strip: 0xff4a3a,
      haze: 0x200806,
      thick: 0.035,
      bright: 0.9,
    },
    shop: { lamp: 0xff8a5a, strip: 0xff6a34, deco: ['locker', 'vent', 'shutter'] },
    cabin: { wall: 0x5c4f66, lamp: 0xd9a8ff, strip: 0xb286ff, deco: ['panel', 'neon', 'locker'] },
    office: { lamp: 0xffc870, strip: 0xffc02e, deco: ['readout', 'panel', 'greeble'] },
  },
  synod: {
    hangar: {
      wall: 0x3d4048,
      floor: 0x26282d,
      ceil: 0x1f2125,
      beam: 0x2e3036,
      lamp: 0xe9dfe4,
      bay: 10,
      ribs: [1.8, 1.7],
      panels: 3.6,
      deco: ['slit', 'vent', 'panel', 'greeble'],
      wear: 0.6,
      thick: 0.006,
      haze: 0x1f0604,
      ambient: 0.065,
      bright: 2,
    },
    cantina: {
      wall: 0x3f3540,
      low: 0x231d26,
      floor: 0x29242d,
      lamp: 0xe0b0ff,
      strip: 0xff5fa2,
      haze: 0x170818,
      thick: 0.024,
      deco: ['panel', 'slit', 'panel'],
      bright: 1,
    },
    med: {
      wall: 0x5c6e6b,
      low: 0x2b3b38,
      band: 0x3dffb4,
      floor: 0x3a4644,
      lamp: 0xd4fff0,
      strip: 0x3dffb4,
      haze: 0x081713,
      deco: ['locker', 'panel', 'readout'],
    },
    yard: {
      lamp: 0xffa050,
      strip: 0xff7a2a,
      floor: 0x2d2a28,
      wear: 0.8,
      haze: 0x200d04,
      thick: 0.014,
      deco: ['greeble', 'vent', 'pipes'],
    },
    forge: {
      lamp: 0xffae70,
      strip: 0xff6a20,
      floor: 0x2b2725,
      wall: 0x4b423d,
      wear: 0.9,
      haze: 0x281004,
      thick: 0.02,
      deco: ['greeble', 'pipes', 'vent'],
    },
    office: {
      lamp: 0xffb0a4,
      floor: 0x232429,
      strip: 0xff3420,
      bright: 1,
      deco: ['readout', 'slit', 'panel'],
    },
  },
}
// Bays burn in another light than the hall they open to.
for (const [k, o] of Object.entries(looks))
  o.dock = {
    ...o.hangar,
    bay: 6,
    ribs: [0.9, 0.8],
    lamp: { concord: 0xffc48a, lantern: 0xa8e8dc, synod: 0xff6a48 }[k],
  }
const made = new Map<string, Style>()
export function styleOf(theme: Theme, kind: string): Style {
  const key = theme + kind
  let st = made.get(key)
  if (!st) made.set(key, (st = { ...styles[theme], ...looks[theme]?.[kind] }))
  return st
}

const unit = new T.BoxGeometry(1, 1, 1),
  plated = 2 // added to the roughness of walls, floors and ceilings until the light bake turns it into a mark
const tint = new T.Color()
// Soft-shaded sheets with color and surface per corner.
class Sheet {
  p: number[] = []
  n: number[] = []
  c: number[] = []
  s: number[] = []
  corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, f: Finish) {
    this.p.push(x, y, z)
    this.n.push(nx, ny, nz)
    this.c.push(tint.r, tint.g, tint.b)
    this.s.push((f.rough ?? 0.6) + (f.glow || f.plain ? 0 : plated), f.metal ?? 0, f.glow ?? 0)
  }
  into(clay: Clay) {
    if (!this.p.length) return
    const g = new T.BufferGeometry()
    for (const [k, v] of [
      ['position', this.p],
      ['normal', this.n],
      ['color', this.c],
      ['surf', this.s],
    ] as const)
      g.setAttribute(k, new T.Float32BufferAttribute(v, 3))
    clay.mesh(g, 0xffffff, 0, 0, 0)
    g.dispose()
  }
}

// ---- Outlines and clipping. Loops run so that the inside is on the left of every edge. ----
const sides = (r: number) => Math.min(96, Math.max(20, Math.round(r * 7)))
const circle = (q: Zone, r: number): P[] => {
  const n = sides(q.r!)
  return Array.from({ length: n }, (_, i) => ({
    x: q.x + Math.cos((i / n) * 6.283185) * r,
    z: q.z + Math.sin((i / n) * 6.283185) * r,
  }))
}
function hullOf(q: Zone): P[] {
  if (q.r !== undefined) return circle(q, q.r)
  const c = Math.cos(q.yaw ?? 0),
    s = Math.sin(q.yaw ?? 0),
    w = q.w! / 2,
    d = q.d! / 2
  return (
    [
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d],
    ] as const
  ).map(([u, v]) => ({ x: q.x + u * c + v * s, z: q.z - u * s + v * c }))
}
const half = (poly: P[], a: P, b: P, keep: 1 | -1): P[] => {
  const out: P[] = [],
    dx = b.x - a.x,
    dz = b.z - a.z,
    at = (p: P) => keep * (dx * (p.z - a.z) - dz * (p.x - a.x))
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length],
      u = at(p),
      v = at(q)
    if (u >= -1e-7) out.push(p)
    if ((u > 1e-7 && v < -1e-7) || (u < -1e-7 && v > 1e-7))
      out.push({ x: p.x + ((q.x - p.x) * u) / (u - v), z: p.z + ((q.z - p.z) * u) / (u - v) })
  }
  return out.length > 2 ? out : []
}
const inside = (poly: P[], cut: P[]) => {
  let at = poly
  for (let i = 0; i < cut.length && at.length; i++) at = half(at, cut[i], cut[(i + 1) % cut.length], 1)
  return at
}
function minus(poly: P[], cut: P[]): P[][] {
  const out: P[][] = []
  let rest = poly
  for (let i = 0; i < cut.length && rest.length; i++) {
    const a = cut[i],
      b = cut[(i + 1) % cut.length],
      off = half(rest, a, b, -1)
    if (off.length && area(off) > 1e-5) {
      out.push(off)
      rest = half(rest, a, b, 1)
    }
  }
  return rest.length && area(rest) > 1e-5 ? out : [poly]
}
const area = (p: P[]) =>
  Math.abs(p.reduce((v, a, i) => v + a.x * p[(i + 1) % p.length].z - p[(i + 1) % p.length].x * a.z, 0)) / 2
const inPane = (w: Pane, x: number, z: number) => Math.abs(x - w.x) < w.w / 2 && Math.abs(z - w.z) < w.d / 2

type Run = { pts: P[]; out: P[]; at: number[]; long: number; over: number; pane?: Pane; loop: boolean }
// Cuts the outline of a zone wherever it enters another zone or a window region.
function runs(d: Deck, panes: Pane[], q: Zone, loop: P[], flip: boolean): Run[] {
  const n = loop.length,
    len = loop.map((a, i) => Math.hypot(loop[(i + 1) % n].x - a.x, loop[(i + 1) % n].z - a.z)),
    acc = [0]
  for (const l of len) acc.push(acc[acc.length - 1] + l)
  const total = acc[n]
  const normal = (i: number): P => {
    const a = loop[((i % n) + n) % n],
      b = loop[(((i + 1) % n) + n) % n],
      l = Math.hypot(b.x - a.x, b.z - a.z),
      k = flip ? -1 : 1
    return { x: (k * (b.z - a.z)) / l, z: (-k * (b.x - a.x)) / l }
  }
  const edge = (s: number) => {
    let i = 0
    while (i < n - 1 && acc[i + 1] <= s) i++
    return i
  }
  const point = (s: number): P => {
    const i = edge(s),
      t = (s - acc[i]) / len[i],
      a = loop[i],
      b = loop[(i + 1) % n]
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
  }
  const key = (s: number): [number, number] => {
    const p = point(s),
      o = normal(edge(s)),
      x = p.x + o.x * 0.012,
      z = p.z + o.z * 0.012
    let over = 0
    for (const v of d.zones) if (v !== q && inZone(v, x, z)) over = Math.max(over, v.h)
    return [over, over ? -1 : panes.findIndex((w) => w.y1 > w.y0 && inPane(w, x, z))]
  }
  const same = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1]
  const marks: { s: number; k: [number, number] }[] = []
  const count = Math.ceil(total / 0.11),
    first = key(total / count / 2)
  let last = first,
    prev = total / count / 2
  for (let i = 1; i <= count; i++) {
    const s = ((i + 0.5) * total) / count,
      k = i === count ? first : key(s)
    if (!same(k, last)) {
      let lo = prev,
        hi = s
      for (let j = 0; j < 14; j++) {
        const mid = (lo + hi) / 2
        if (same(key(mid % total), last)) lo = mid
        else hi = mid
      }
      marks.push({ s: hi, k })
      last = k
    }
    prev = s
  }
  const build = (s0: number, s1: number, k: [number, number], closed: boolean): Run => {
    const pts: P[] = [],
      out: P[] = [],
      at: number[] = []
    const add = (s: number, p: P, o: P) => {
      pts.push(p)
      out.push(o)
      at.push(s - s0)
    }
    if (!closed) add(s0, point(s0 % total), normal(edge(s0 % total)))
    for (let lap = 0; lap < 2; lap++)
      for (let i = 0; i < n; i++) {
        const s = acc[i] + lap * total
        if (closed ? lap || s < s0 - 1e-6 : s <= s0 + 1e-4 || s >= s1 - 1e-4) continue
        const a = normal(i - 1),
          b = normal(i),
          k2 = 1 / Math.max(0.35, (1 + a.x * b.x + a.z * b.z) / 2)
        add(s, loop[i], { x: ((a.x + b.x) / 2) * k2, z: ((a.z + b.z) / 2) * k2 })
      }
    if (closed) add(total, pts[0], out[0])
    else add(s1, point(s1 % total), normal(edge((s1 - 1e-5) % total)))
    return { pts, out, at, long: s1 - s0, over: k[0], pane: k[1] < 0 ? undefined : panes[k[1]], loop: closed }
  }
  if (!marks.length) return [build(0, total, first, true)]
  return marks
    .map((m, i) => build(m.s, i + 1 < marks.length ? marks[i + 1].s : marks[0].s + total, m.k, false))
    .filter((r) => r.long > 0.02)
}
// Position on a run, with the direction that faces the room.
const onRun = (r: Run, s: number) => {
  let i = 0
  while (i < r.at.length - 2 && r.at[i + 1] < s) i++
  const a = r.pts[i],
    b = r.pts[i + 1],
    l = r.at[i + 1] - r.at[i] || 1,
    t = Math.min(1, Math.max(0, (s - r.at[i]) / l)),
    dx = (b.x - a.x) / l,
    dz = (b.z - a.z) / l,
    side = r.out[i].x * dz - r.out[i].z * dx > 0 ? -1 : 1
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(side * dz, -side * dx) }
}

export type Chunk = { clay: Clay; zone: Zone; name: string; st: Style; air: Air; roof?: Roof }
export type Shell = { chunks: Chunk[]; bulbs: Bulb[] }

export function shell(d: Deck, plan: Plan, big: boolean): Shell {
  const rand = rng(d.id.length * 131 + 7),
    bulbs: Bulb[] = [],
    chunks: Shell['chunks'] = []
  let step = big ? 2 : 0.9
  const roofs = plan.panes.filter((w) => w.canopy),
    walls = plan.panes
  // The zone that owns a shared bit of ceiling: the highest, then the first.
  const rank = d.zones.map((q, i) => q.h * 1000 - i)
  const higher = (q: Zone, x: number, z: number) => d.zones.some((v) => v.h > q.h && inZone(v, x, z))

  d.zones.forEach((q, zi) => {
    const clay = new Clay(),
      st = styleOf(plan.theme, q.kind),
      hall = q.kind === 'hangar' && big,
      vast = hall || (q.kind === 'dock' && big),
      tall = q.h > 6.5,
      outer = hullOf(q),
      inner = q.r0 ? circle(q, q.r0) : undefined,
      k = d.id === 'concord' && q.kind === 'garden'
    let roof: Roof | undefined
    step = k ? 1 : big ? 2 : 0.9
    // ---- floor and ceiling ----
    const sheet = new Sheet()
    const lid = (up: boolean) => {
      const R = q.r ?? Math.hypot(q.w!, q.d!) / 2,
        cells = Math.ceil((R * 2) / step)
      const own = d.zones.flatMap((v, i) =>
        rank[i] > rank[zi] && Math.hypot(v.x - q.x, v.z - q.z) < R + (v.r ?? Math.hypot(v.w!, v.d!) / 2)
          ? [
              {
                o: hullOf(v),
                hole: v.r0 ? circle(v, v.r0) : undefined,
                x: v.x,
                z: v.z,
                round: v.r !== undefined,
                r: (v.r ?? Math.hypot(v.w!, v.d!) / 2) + step,
              },
            ]
          : [],
      )
      for (let j = 0; j < cells; j++)
        for (let i = 0; i < cells; i++) {
          const x0 = q.x - R + i * step,
            z0 = q.z - R + j * step
          // Whole cells outside a circle need no cutting.
          const mx = x0 + step / 2,
            mz = z0 + step / 2,
            away = Math.hypot(mx - q.x, mz - q.z)
          if (q.r !== undefined && (away > q.r + step || away < (q.r0 ?? 0) - step)) continue
          const cell = [
            { x: x0, z: z0 },
            { x: x0 + step, z: z0 },
            { x: x0 + step, z: z0 + step },
            { x: x0, z: z0 + step },
          ]
          let polys: P[][] = [q.r !== undefined && away < q.r - step ? cell : inside(cell, outer)].filter(
            (p) => p.length,
          )
          if (!polys.length) continue
          if (inner && away < q.r0! + step)
            polys = polys.flatMap((p) => (inside(p, inner).length ? minus(p, inner) : [p]))
          for (const v of own) {
            const { o, hole } = v
            const near = Math.hypot(mx - v.x, mz - v.z)
            if (near > v.r) continue
            if (v.round && !hole && near < v.r - step * 2.2) {
              polys = []
              break
            }
            polys = polys.flatMap((p) => {
              const hit = inside(p, o)
              if (!hit.length || area(hit) < 1e-5) return [p]
              const keep = area(hit) > area(p) - 1e-5 ? [] : minus(p, o)
              const core = hole ? inside(p, hole) : []
              return core.length ? [...keep, core] : keep
            })
          }
          if (!up)
            for (const w of roofs) {
              const o = [
                { x: w.x - w.w / 2, z: w.z - w.d / 2 },
                { x: w.x + w.w / 2, z: w.z - w.d / 2 },
                { x: w.x + w.w / 2, z: w.z + w.d / 2 },
                { x: w.x - w.w / 2, z: w.z + w.d / 2 },
              ]
              polys = polys.flatMap((p) => {
                const hit = inside(p, o)
                return !hit.length || area(hit) < 1e-5 ? [p] : area(hit) > area(p) - 1e-5 ? [] : minus(p, o)
              })
            }
          const ground = (px: number, pz: number) => {
            // Trampled grass with stone paths: a circle around the memorial and four ways out.
            const x = px - q.x,
              z = pz - q.z,
              l = Math.hypot(x, z),
              path = (l < 8.4 && l > 3) || Math.min(Math.abs(x), Math.abs(z)) < 1.6 || l > 16.9,
              rand = () => Math.abs(Math.sin(px * 127.1 + pz * 311.7) * 43758.5) % 1
            tint
              .setHex(path ? 0x6b665c : rand() < 0.5 ? 0x3a3023 : rand() < 0.75 ? 0x40432a : 0x35401f)
              .multiplyScalar(path ? 0.85 + rand() * 0.2 : 0.7 + rand() * 0.45)
          }
          for (const p of polys)
            for (let t = 1; t < p.length - 1; t++) {
              // Seen from above these loops run clockwise, so a floor takes them reversed.
              const tri = up ? [p[0], p[t + 1], p[t]] : [p[0], p[t], p[t + 1]]
              for (const v of tri) {
                if (k && up) ground(Math.round(v.x), Math.round(v.z))
                sheet.corner(
                  v.x,
                  up ? 0 : q.h,
                  v.z,
                  0,
                  up ? 1 : -1,
                  0,
                  up
                    ? k
                      ? { rough: 0.95, plain: true }
                      : { rough: 0.42, metal: 0.25 }
                    : { rough: 0.7, metal: 0.1 },
                )
              }
            }
        }
    }
    tint.setHex(q.kind === 'street' ? 0x35302b : st.floor)
    lid(true)
    tint.setHex(st.ceil)
    lid(false)

    // ---- walls ----
    const cove = tall ? 0.9 : Math.min(0.32, q.h * 0.13),
      stripe = tall ? 2.4 : 1.02
    const profile: Strip[] = [
      [0, 0.07, st.low, { rough: 0.7, metal: 0.3 }],
      [tall ? 0.4 : 0.16, 0.07, st.low, { rough: 0.7, metal: 0.3 }],
      [tall ? 0.44 : 0.18, 0.012, st.low, st.finish],
      [stripe - 0.16, 0.012, st.band, st.finish],
      [stripe, 0.012, st.wall, st.finish],
    ]
    for (let y = stripe + step; y < q.h - cove - 0.4; y += step) profile.push([y, 0.012, st.wall, st.finish])
    profile.push(
      [q.h - cove - 0.14, 0.012, dark, metal],
      [q.h - cove - 0.05, 0.012, st.strip, lit(tall ? 2 : 1.5)],
      [q.h - cove, 0.03, st.rib, st.finish],
      [q.h, cove * 1.1, st.rib],
    )
    const straight: Strip[] = [...profile.slice(0, -4), [q.h - 0.1, 0.02, st.rib, metal], [q.h, 0.02, st.rib]]
    const lay = (r: Run, pr: Strip[], y0: number, y1: number) => {
      for (let i = 0; i < pr.length - 1; i++) {
        const [ya, oa, color, f = st.finish] = pr[i],
          [yb, ob] = pr[i + 1],
          a = Math.max(ya, y0),
          b = Math.min(yb, y1)
        if (b - a < 1e-4) continue
        const o = (y: number) => oa + ((ob - oa) * (y - ya)) / Math.max(1e-6, yb - ya)
        tint.setHex(color)
        const hy = yb - ya,
          ho = ob - oa,
          hl = Math.hypot(hy, ho),
          up = -ho / hl,
          flat = hy / hl
        for (let j = 0; j < r.pts.length - 1; j++) {
          const cuts = Math.max(1, Math.ceil((r.at[j + 1] - r.at[j]) / step))
          for (let c = 0; c < cuts; c++) {
            const v = [c / cuts, (c + 1) / cuts].map((t) => {
              const m = (a2: number, b2: number) => a2 + (b2 - a2) * t,
                ox = m(r.out[j].x, r.out[j + 1].x),
                oz = m(r.out[j].z, r.out[j + 1].z)
              return { x: m(r.pts[j].x, r.pts[j + 1].x), z: m(r.pts[j].z, r.pts[j + 1].z), ox, oz }
            })
            // Flat walls keep their true normal at corners, round ones blend.
            const ex = v[1].x - v[0].x,
              ez = v[1].z - v[0].z,
              el = Math.hypot(ex, ez) || 1,
              sgn = v[0].ox * ez - v[0].oz * ex > 0 ? 1 : -1,
              fx = (sgn * ez) / el,
              fz = (-sgn * ex) / el
            const put = (w: (typeof v)[0], y: number) => {
              const nl = Math.hypot(w.ox, w.oz) || 1,
                nx = q.r !== undefined ? w.ox / nl : fx,
                nz = q.r !== undefined ? w.oz / nl : fz
              sheet.corner(w.x - w.ox * o(y), y, w.z - w.oz * o(y), -nx * flat, up, -nz * flat, f)
            }
            const [m, n] = sgn > 0 ? [v[1], v[0]] : [v[0], v[1]]
            put(n, a)
            put(m, a)
            put(m, b)
            put(n, a)
            put(m, b)
            put(n, b)
          }
        }
      }
    }
    const loops: [P[], boolean][] = [[outer, false]]
    if (inner) loops.push([inner, true])
    for (const [loop, flip] of loops)
      for (const r of runs(d, walls, q, loop, flip)) {
        const box = (s: number, draw: () => void) => {
          const p = onRun(r, s)
          clay.at(p.x, 0, p.z, 0, p.yaw, 0, draw)
        }
        const along = (y: number, h: number, inward: number, depth: number, color: number, f: Finish) => {
          for (let j = 0; j < r.pts.length - 1; j++) {
            const l = r.at[j + 1] - r.at[j]
            if (l > 1e-3)
              box((r.at[j] + r.at[j + 1]) / 2, () =>
                clay.mesh(unit, color, 0, y, inward, l + 0.03, h, depth, f),
              )
          }
        }
        if (r.over) {
          // Open to another room. Keep a header where that room is lower.
          if (r.over < q.h - 0.01) {
            lay(r, profile.slice(-4)[0][0] > r.over ? profile : straight, r.over, q.h)
            along(r.over + 0.05, 0.12, 0.02, 0.1, st.rib, metal)
            along(r.over + 0.16, 0.05, 0.02, 0.06, st.strip, lit(1.6))
          }
          continue
        }
        if (r.pane) {
          const w = r.pane,
            top = w.canopy === 1 ? q.h : Math.min(w.y1, q.h)
          lay(r, straight, 0, w.y0)
          if (top < q.h) lay(r, straight, top, q.h)
          if (w.y0 > 0.05) {
            along(w.y0 + 0.03, 0.09, -0.04, 0.26, st.rib, metal)
            along(w.y0 - 0.09, 0.03, 0.03, 0.03, st.strip, lit(1.5))
          }
          along(top - 0.05, 0.11, -0.04, 0.24, st.rib, metal)
          const n = Math.max(1, Math.round(r.long / (w.every ?? 1.2)))
          for (let i = 0; i <= n; i++) {
            if (r.loop && i === n) continue
            const p = onRun(r, (r.long * i) / n),
              t = big ? 0.24 : 0.09
            clay.at(p.x, 0, p.z, 0, p.yaw, 0, () => {
              clay.box(st.beam, 0, (w.y0 + top) / 2, -0.02, t, top - w.y0, t * 1.8, {
                ...metal,
                bevel: 0.015,
              })
              if (i % 2 === 0 && big)
                clay.mesh(
                  unit,
                  st.strip,
                  0,
                  (w.y0 + top) / 2,
                  t * 0.95,
                  0.04,
                  (top - w.y0) * 0.9,
                  0.02,
                  lit(1.2),
                )
            })
            // Canopy spars run back to where the roof begins.
            if (w.canopy === 1) {
              const back = w.z + w.d / 2,
                pinch = q.x + (p.x - q.x) * 0.72
              if (back - p.z > 0.15) beam(p.x, p.z, pinch, back, q.h, t * 0.9, t * 1.2, st.beam, true)
            }
          }
          continue
        }
        lay(r, profile, 0, q.h)
        const n = Math.max(1, Math.round(r.long / st.bay)),
          [rw, rd] = st.ribs,
          ribTop = q.h - cove
        for (let i = 0; i <= n; i++) {
          if (r.loop && i === n) continue
          const s = (r.long * i) / n,
            end = !r.loop && (i === 0 || i === n)
          box(end ? Math.min(r.long - 0.01, Math.max(0.01, s)) : s, () => {
            const w = end ? rw * 1.15 : rw
            if (plan.theme === 'corsair') {
              // Padded half hoops.
              clay.tube(st.rib, 0, ribTop / 2, 0.02, w, ribTop, rd * 2, { rough: 0.8, sides: 8 })
              clay.tube(st.rib, 0, q.h - cove / 2 + 0.02, cove * 0.55, w, cove * 1.5, rd * 1.6, {
                rough: 0.8,
                sides: 8,
                rot: [0.85, 0, 0],
              })
              for (const y of [0.35, 1.05, 1.75])
                clay.mesh(unit, st.low, 0, y, rd * 0.55, w * 1.08, 0.035, rd * 1.1, { rough: 0.9 })
            } else {
              clay.box(st.rib, 0, ribTop / 2, rd / 2, w, ribTop, rd, {
                ...st.finish,
                bevel: big ? 0.06 : 0.025,
              })
              clay.box(st.rib, 0, q.h - cove / 2, cove * 0.5 + rd * 0.4, w, cove * 1.45, rd, {
                ...st.finish,
                rot: [0.83, 0, 0],
                bevel: 0.02,
              })
              clay.box(st.low, 0, big ? 0.35 : 0.12, rd * 0.6, w * 1.25, big ? 0.7 : 0.24, rd * 1.3, {
                ...metal,
                bevel: 0.02,
              })
              if (!end && i % 2 === 0)
                clay.mesh(
                  unit,
                  st.strip,
                  0,
                  ribTop * 0.62,
                  rd + 0.008,
                  w * 0.16,
                  ribTop * 0.34,
                  0.012,
                  lit(1.3),
                )
            }
          })
          if (i === n || r.long / n < st.bay * 0.45) continue
          // Something on the wall between two ribs.
          const wide = r.long / n - rw - 0.12
          box(s + r.long / n / 2, () => {
            const top = ribTop - 0.25
            const rise = vast ? 7.2 : 3.3
            for (let y0 = stripe + 0.12, t = 0; y0 < top - 0.5; y0 += tall ? rise : 99, t++)
              decorate(
                clay,
                st,
                st.deco[Math.floor(rand() * st.deco.length)],
                wide,
                y0,
                Math.min(top, y0 + (tall ? rise - 0.4 : 99)),
                rand,
                t,
              )
            if (!tall || rand() < 0.5) skirt(clay, st, wide, tall ? 0.5 : 0.24, stripe - 0.24, rand)
          })
        }
      }

    // ---- beams, lamps and floor lines ----
    function beam(
      ax: number,
      az: number,
      bx: number,
      bz: number,
      y: number,
      w: number,
      h: number,
      color: number,
      free = false,
    ) {
      const l = Math.hypot(bx - ax, bz - az),
        n = Math.max(1, Math.ceil(l / (big ? 1.2 : 0.4))),
        yaw = Math.atan2(bx - ax, bz - az)
      let from = -1
      for (let i = 0; i <= n; i++) {
        const t = (i + 0.5) / n,
          x = ax + (bx - ax) * t,
          z = az + (bz - az) * t,
          ok = i < n && (free || (inZone(q, x, z) && !higher(q, x, z) && !roofs.some((v) => inPane(v, x, z))))
        if (ok && from < 0) from = i
        if (!ok && from >= 0) {
          const a = from / n,
            b = i / n
          clay.at(ax + ((bx - ax) * (a + b)) / 2, y, az + ((bz - az) * (a + b)) / 2, 0, yaw, 0, () =>
            clay.box(color, 0, -h / 2, 0, w, h, l * (b - a), { ...metal, bevel: 0.02 }),
          )
          from = -1
        }
      }
    }
    const bw = hall ? 1.5 : big ? 0.45 : 0.14,
      bh = hall ? 2.2 : big ? 0.5 : 0.11
    const lamp = (x: number, z: number, yaw: number, l: number, color = st.lamp) => {
      if (!inZone(q, x, z) || higher(q, x, z) || roofs.some((v) => inPane(v, x, z))) return
      if (d.zones.some((v, i) => v !== q && v.h === q.h && i < zi && inZone(v, x, z))) return
      const wide = big ? 0.7 : 0.26
      clay.at(x, q.h, z, 0, yaw, 0, () => {
        clay.box(st.beam, 0, -0.05, 0, wide + 0.14, 0.1, l + 0.14, { ...metal, bevel: 0.02 })
        clay.mesh(unit, color, 0, -0.1, 0, wide, 0.03, l, lit(big ? 2.6 : 2.2))
        for (let i = 1; i < 4; i++)
          clay.mesh(unit, st.beam, 0, -0.12, -l / 2 + (l * i) / 4, wide + 0.06, 0.03, 0.04, metal)
      })
      bulbs.push({ x, y: q.h - 0.3, z, color, power: 1, range: q.h * 1.6 + (big ? 7 : 2.6) })
    }
    // Under a glass roof there is nothing to hang a lamp on. Instruments and stars still light the room a little.
    if (
      roofs.some((v) => inPane(v, q.x, q.z)) ||
      roofs.some((v) => v.canopy === 1 && Math.hypot(v.x - q.x, v.z - q.z) < 4 + (q.r ?? 0))
    ) {
      const back = q.r ? q.r * 0.45 : 0
      bulbs.push({
        x: q.x,
        y: q.h - 0.35,
        z: q.z + back,
        color: st.lamp,
        power: big ? 0.9 : 0.8,
        range: q.h * 1.7 + (q.r ?? 2) * 0.9,
      })
    }
    const red = plan.theme === 'synod' || plan.theme === 'separatist',
      hue = (i: number) =>
        red
          ? i % 4 === 1
            ? 0xff6a4a
            : st.lamp
          : plan.theme === 'lantern'
            ? [0xffdcb4, 0xff9a60, 0x6fd8e0, 0xffe2bc, 0xff6aa8][i % 5]
            : st.lamp
    if (vast) {
      roof = { h: q.h - 1, sx: 24, sz: 24, ox: 0, oz: 0, w: 1.3, l: 3.4, color: st.lamp, power: 1.5 }
    }
    if (q.r0) {
      const mid = (q.r! + q.r0) / 2,
        n = Math.round((mid * 6.283) / (big ? 7 : 2.4))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283,
          c = Math.cos(a),
          s = Math.sin(a)
        beam(q.x + c * q.r0, q.z + s * q.r0, q.x + c * q.r!, q.z + s * q.r!, q.h, bw, bh, st.beam)
        const m = a + 3.1416 / n
        lamp(q.x + Math.cos(m) * mid, q.z + Math.sin(m) * mid, -m, big ? 2.6 : 0.9, hue(i))
      }
    } else if (q.r !== undefined) {
      const n = Math.max(6, Math.round(q.r * (big ? 0.9 : 2)))
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * 6.283
        beam(
          q.x + Math.cos(a) * q.r * 0.28,
          q.z + Math.sin(a) * q.r * 0.28,
          q.x + Math.cos(a) * q.r,
          q.z + Math.sin(a) * q.r,
          q.h,
          bw,
          bh,
          st.beam,
        )
      }
      if (!higher(q, q.x, q.z) && !roofs.some((v) => inPane(v, q.x, q.z))) {
        const r = Math.min(q.r * 0.26, 2.6)
        clay.tube(st.beam, q.x, q.h - 0.08, q.z, r * 2, 0.16, r * 2, { ...metal, sides: 24 })
        clay.mesh(new T.TorusGeometry(r * 0.72, r * 0.1, 6, 28), st.lamp, q.x, q.h - 0.17, q.z, 1, 1, 1, {
          ...lit(2.4),
          rot: [Math.PI / 2, 0, 0],
        })
        bulbs.push({
          x: q.x,
          y: q.h - 0.4,
          z: q.z,
          color: hue(0),
          power: 1.15,
          range: q.h * 1.6 + q.r * (big ? 0.8 : 0.5) + 1.5,
        })
      }
      const m = q.r > 9 ? Math.round(q.r * 0.6) : q.r > 3.4 ? 6 : 0
      for (let i = 0; i < m; i++) {
        const a = (i / m) * 6.283
        lamp(q.x + Math.cos(a) * q.r * 0.7, q.z + Math.sin(a) * q.r * 0.7, -a, big ? 2.4 : 0.8, hue(i))
      }
    } else {
      const c = Math.cos(q.yaw ?? 0),
        s = Math.sin(q.yaw ?? 0),
        w = q.w!,
        D = q.d!,
        deep = D >= w,
        L = deep ? D : w,
        W = deep ? w : D,
        at = (u: number, v: number): P => ({
          x: q.x + (deep ? u : v) * c + (deep ? v : u) * s,
          z: q.z - (deep ? u : v) * s + (deep ? v : u) * c,
        }),
        n = Math.max(1, Math.round(L / (st.bay * (big ? 1.25 : 1)))),
        rows = Math.max(1, Math.round(W / (big ? 11 : 5))),
        yaw = (q.yaw ?? 0) + (deep ? 0 : Math.PI / 2)
      for (let i = 1; i < n; i++) {
        const a = at(-W / 2, -L / 2 + (L * i) / n),
          b = at(W / 2, -L / 2 + (L * i) / n)
        beam(a.x, a.z, b.x, b.z, q.h, bw, bh, st.beam)
      }
      if (vast) return void finish()
      const m = Math.max(1, Math.round(L / (big ? 7.5 : 2.6)))
      if (!q.yaw)
        roof = {
          h: q.h - 0.1,
          sx: deep ? W / rows : L / m,
          sz: deep ? L / m : W / rows,
          ox: q.x + (deep ? W / rows : L / m) * (((deep ? rows : m) % 2) - 1) * 0.5,
          oz: q.z + (deep ? L / m : W / rows) * (((deep ? m : rows) % 2) - 1) * 0.5,
          w: deep ? 0.35 : Math.min(big ? 1.7 : 0.65, (L / m) * 0.3),
          l: deep ? Math.min(big ? 1.7 : 0.65, (L / m) * 0.3) : 0.35,
          color: st.lamp,
          power: 1.4,
        }
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < m; i++) {
          const p = at(-W / 2 + (W * (j + 0.5)) / rows, -L / 2 + (L * (i + 0.5)) / m)
          lamp(p.x, p.z, yaw, Math.min(big ? 3.4 : 1.3, (L / m) * 0.6), hue(i + j))
        }
      // Walkway lines along the long way.
      if (W > 1.4 && !k)
        for (const e of [-1, 1]) {
          const a = at((e * W) / 2 - e * (big ? 1.1 : 0.34), -L / 2),
            b = at((e * W) / 2 - e * (big ? 1.1 : 0.34), L / 2)
          line(a, b, big ? 0.16 : 0.05)
        }
    }
    function line(a: P, b: P, w: number) {
      const l = Math.hypot(b.x - a.x, b.z - a.z),
        n = Math.max(1, Math.ceil(l / 0.5)),
        yaw = Math.atan2(b.x - a.x, b.z - a.z)
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n,
          x = a.x + (b.x - a.x) * t,
          z = a.z + (b.z - a.z) * t
        if (d.zones.some((v) => v !== q && inZone(v, x, z))) continue
        clay.at(x, 0.006, z, 0, yaw, 0, () =>
          clay.mesh(unit, st.inlay, 0, 0, 0, w, 0.008, l / n + 0.01, { rough: 0.6, metal: 0.1 }),
        )
      }
    }
    if (q.r !== undefined && !k) {
      // Inlaid circles.
      const rings = q.r0 ? [q.r0 + (q.r - q.r0) * 0.22, q.r - (q.r - q.r0) * 0.22] : [q.r * 0.86, q.r * 0.5]
      for (const r of rings) {
        const n = sides(r),
          w = big ? 0.13 : 0.07
        tint.setHex(st.inlay)
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283185,
            b = ((i + 1) / n) * 6.283185,
            m = (a + b) / 2
          if (d.zones.some((v) => v !== q && inZone(v, q.x + Math.cos(m) * r, q.z + Math.sin(m) * r)))
            continue
          const pt = (t: number, e: number) =>
            sheet.corner(q.x + Math.cos(t) * (r + e), 0.01, q.z + Math.sin(t) * (r + e), 0, 1, 0, {
              rough: 0.5,
              metal: 0.2,
            })
          ;(pt(a, -w), pt(b, w), pt(a, w), pt(a, -w), pt(b, -w), pt(b, w))
        }
      }
    }
    finish()
    function finish() {
      sheet.into(clay)
      chunks.push({
        clay,
        zone: q,
        name: q.name ?? q.kind,
        st,
        air: { haze: st.haze, thick: st.thick, wear: st.wear, panels: st.panels },
        roof,
      })
    }
  })
  // Big lamps of hangars hang where the plan says.
  for (const l of plan.lamps) {
    const k = chunks.find((c) => inZone(c.zone, l.x, l.z))
    if (!k) continue
    const y = l.y ?? k.zone.h - 0.5,
      hall = k.zone.kind === 'hangar',
      color = l.color ?? k.st.lamp,
      [w, D] = hall ? [2.6, 6.8] : [1.2, 4.4]
    k.clay
      .box(k.st.beam, l.x, y + 0.25, l.z, w + 0.5, 0.6, D + 0.5, { ...metal, bevel: 0.08 })
      .mesh(unit, color, l.x, y - 0.06, l.z, w, 0.05, D, lit(4.5))
    for (let i = 1; i < 5; i++)
      k.clay.mesh(unit, k.st.beam, l.x, y - 0.1, l.z - D / 2 + (D * i) / 5, w + 0.2, 0.08, 0.14, metal)
    bulbs.push({ x: l.x, y: y - 0.4, z: l.z, color, power: l.power ?? 1, range: l.range ?? 20 })
  }
  // Lattice over big skylights.
  for (const w of roofs)
    if (w.canopy !== 1) {
      const q = d.zones.find((v) => inZone(v, w.x, w.z)),
        chunk = chunks.find((c) => c.zone === q)
      if (!q || !chunk) continue
      const { clay, st } = chunk
      const nx = Math.round(w.w / (w.every ?? 3)),
        nz = Math.round(w.d / (w.every ?? 3)),
        f: Finish = { ...metal, bevel: 0.03 }
      for (let i = 0; i <= nx; i++)
        clay.box(st.beam, w.x - w.w / 2 + (w.w * i) / nx, q.h - 0.15, w.z, i % nx ? 0.16 : 0.4, 0.4, w.d, f)
      for (let i = 0; i <= nz; i++)
        clay.box(
          st.beam,
          w.x,
          q.h - 0.15,
          w.z - w.d / 2 + (w.d * i) / nz,
          w.w,
          i % nz ? 0.3 : 0.5,
          i % nz ? 0.16 : 0.4,
          f,
        )
    }
  return { chunks, bulbs }
}

function skirt(c: Clay, st: Style, w: number, y0: number, y1: number, rand: () => number) {
  const k = rand(),
    h = y1 - y0
  if (h < 0.3 || w < 0.3) return
  if (k < 0.4) {
    c.box(st.low, 0, y0 + h / 2, 0.02, w * 0.94, h * 0.84, 0.05, { ...metal, bevel: 0.015 })
    for (let i = 0; i < 4; i++)
      c.mesh(unit, dark, 0, y0 + h * (0.28 + i * 0.15), 0.05, w * 0.7, h * 0.05, 0.01, metal)
  } else if (k < 0.7)
    c.box(st.low, 0, y0 + h / 2, 0.02, w * 0.9, h * 0.7, 0.06, { ...st.finish, bevel: 0.02 })
}
function decorate(
  c: Clay,
  st: Style,
  kind: string,
  w: number,
  y0: number,
  y1: number,
  rand: () => number,
  tier: number,
) {
  const h = y1 - y0,
    y = (y0 + y1) / 2,
    f: Finish = { ...st.finish, bevel: 0.02 }
  if (w < 0.25 || h < 0.3) return
  if (kind === 'panel') {
    c.box(st.wall, 0, y, 0.02, w * 0.94, h * 0.92, 0.05, f)
    c.box(st.rib, 0, y0 + h * 0.24, 0.045, w * 0.8, h * 0.3, 0.03, f)
    for (const s of [-1, 1]) c.mesh(unit, st.low, s * w * 0.42, y + h * 0.36, 0.05, 0.04, 0.04, 0.01, metal)
  } else if (kind === 'lightbar') {
    c.box(st.rib, 0, y, 0.02, w * 0.94, h * 0.92, 0.05, f)
    c.box(dark, 0, y, 0.045, Math.min(0.5, w * 0.3), h * 0.8, 0.02, metal)
    c.mesh(unit, st.strip, 0, y, 0.058, Math.min(0.2, w * 0.1), h * 0.72, 0.01, lit(1.8))
  } else if (kind === 'locker') {
    const n = Math.max(2, Math.round(w / 0.5))
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / n
      c.box(st.wall, x, y, 0.03, (w / n) * 0.92, h * 0.94, 0.08, f).mesh(
        unit,
        dark,
        x + (w / n) * 0.3,
        y,
        0.075,
        0.025,
        h * 0.2,
        0.01,
        metal,
      )
      c.mesh(unit, i % 3 ? st.strip : 0x6fff9a, x, y + h * 0.38, 0.074, 0.05, 0.02, 0.01, lit(1.6))
    }
  } else if (kind === 'vent') {
    c.box(st.low, 0, y, 0.01, w * 0.9, h * 0.8, 0.04, { ...metal, bevel: 0.02 }).mesh(
      unit,
      soot,
      0,
      y,
      0.03,
      w * 0.8,
      h * 0.68,
      0.01,
    )
    const n = Math.max(4, Math.round((h * 0.68) / (tier || h > 2 ? 0.28 : 0.13)))
    for (let i = 0; i < n; i++)
      c.mesh(
        unit,
        st.rib,
        0,
        y - h * 0.34 + ((i + 0.5) * h * 0.68) / n,
        0.045,
        w * 0.8,
        ((h * 0.68) / n) * 0.45,
        0.03,
        { ...metal, rot: [0.5, 0, 0] },
      )
  } else if (kind === 'readout') {
    c.box(st.rib, 0, y, 0.02, w * 0.94, h * 0.92, 0.05, f).box(
      dark,
      0,
      y,
      0.05,
      w * 0.66,
      h * 0.44,
      0.04,
      metal,
    )
    c.mesh(unit, 0x0b2230, 0, y, 0.073, w * 0.58, h * 0.36, 0.004, { rough: 0.15, metal: 0.2 })
    for (let i = 0; i < 5; i++)
      c.mesh(
        unit,
        i === 2 ? 0xffd070 : st.strip,
        -w * 0.05 * (i % 2),
        y + h * (0.13 - i * 0.065),
        0.077,
        w * (0.2 + rand() * 0.28),
        h * 0.022,
        0.003,
        lit(1.5),
      )
  } else if (kind === 'greeble') {
    c.box(st.low, 0, y, 0.01, w * 0.94, h * 0.9, 0.04, { ...metal, bevel: 0.02 })
    for (let i = 0; i < 9; i++) {
      const a = w * (0.1 + rand() * 0.28),
        b = h * (0.08 + rand() * 0.22)
      c.mesh(
        unit,
        [iron, steel, st.wall, dark, st.rib][Math.floor(rand() * 5)],
        (rand() - 0.5) * (w * 0.9 - a),
        y + (rand() - 0.5) * (h * 0.86 - b),
        0.05,
        a,
        b,
        0.05 + rand() * 0.07,
        metal,
      )
    }
    c.mesh(unit, st.strip, w * 0.3, y + h * 0.3, 0.1, 0.05, 0.05, 0.03, lit(2))
  } else if (kind === 'pipes') {
    const n = Math.max(2, Math.min(5, Math.round(w / 0.28)))
    for (let i = 0; i < n; i++) {
      const x = -w * 0.38 + (w * 0.76 * i) / (n - 1),
        r = (0.05 + rand() * 0.06) * (h > 2.2 ? 1.7 : 1)
      c.tube([steel, iron, st.band, st.rib][Math.floor(rand() * 4)], x, y, r * 0.8, r * 2, h, r * 2, {
        ...metal,
        sides: 7,
      })
      c.mesh(unit, iron, x, y0 + h * (0.2 + rand() * 0.6), r, r * 2.8, r, r * 2.4, metal)
    }
  } else if (kind === 'slit') {
    c.box(st.rib, 0, y, 0.03, w * 0.5, h * 0.96, 0.1, { ...metal, bevel: 0.05 })
    c.mesh(unit, st.strip, 0, y, 0.085, Math.min(0.14, w * 0.08), h * 0.8, 0.01, lit(1.9))
  } else if (kind === 'pad') {
    const n = 3
    for (let i = 0; i < n; i++)
      c.box(st.wall, 0, y0 + (h * (i + 0.5)) / n, 0.03, w * 0.98, (h / n) * 0.93, 0.13, {
        rough: 0.9,
        bevel: 0.055,
      })
  } else if (kind === 'net') {
    c.box(st.low, 0, y, 0.01, w * 0.94, h * 0.9, 0.03, metal)
    for (let i = 0; i < 4; i++)
      c.mesh(unit, 0xb78f45, 0, y - h * 0.34 + i * h * 0.22, 0.09, w * 0.94, 0.03, 0.012, {
        rough: 0.9,
      }).mesh(unit, 0xb78f45, -w * 0.35 + i * w * 0.23, y, 0.09, 0.03, h * 0.86, 0.012, { rough: 0.9 })
    c.box(0x6b5a3e, -w * 0.15, y - h * 0.18, 0.06, w * 0.4, h * 0.3, 0.1, { rough: 0.9, bevel: 0.05 }).box(
      0x59624a,
      w * 0.2,
      y - h * 0.2,
      0.05,
      w * 0.3,
      h * 0.24,
      0.09,
      { rough: 0.9, bevel: 0.05 },
    )
  } else if (kind === 'neon') {
    const hue = [0xff3f8f, 0x3fe0ff, 0xffb12a, 0x8f6fff][Math.floor(rand() * 4)]
    c.box(dark, 0, y, 0.03, w * 0.8, h * 0.6, 0.07, metal)
    const pick = Math.floor(rand() * 3)
    if (pick === 0)
      c.ring(hue, 0, y, 0.09, Math.min(w, h) * 0.2, 0.03, lit(2.6)).mesh(
        unit,
        hue,
        0,
        y,
        0.09,
        Math.min(w, h) * 0.5,
        0.05,
        0.03,
        { ...lit(2.6), rot: [0, 0, 0.6] },
      )
    else
      for (let i = 0; i < 4; i++)
        c.mesh(
          unit,
          pick > 1 && i % 2 ? 0xffb12a : hue,
          (rand() - 0.5) * w * 0.3,
          y + h * (0.18 - i * 0.12),
          0.08,
          w * (0.2 + rand() * 0.22),
          0.07,
          0.03,
          lit(2.4),
        )
  } else if (kind === 'shutter') {
    c.box(st.band, 0, y, 0.02, w * 0.94, h * 0.94, 0.06, { ...rust, bevel: 0.03 })
    const n = Math.round(h / 0.22)
    for (let i = 0; i < n; i++)
      c.mesh(unit, st.rib, 0, y0 + (h * (i + 0.5)) / n, 0.055, w * 0.84, 0.06, 0.04, metal)
  } else if (kind === 'hedge') {
    // A framed wall garden.
    c.box(st.rib, 0, y, 0.06, w * 0.84, h * 0.92, 0.16, f).mesh(
      unit,
      0x2b4a28,
      0,
      y,
      0.15,
      w * 0.74,
      h * 0.8,
      0.02,
      { rough: 0.95 },
    )
    for (let i = 0; i < 24; i++)
      c.mesh(
        leaf,
        [0x3f7a3a, 0x5a9a48, 0x2f6634][i % 3],
        (rand() - 0.5) * w * 0.7,
        y0 + h * (0.14 + rand() * 0.72),
        0.17,
        0.35 + rand() * 0.35,
        0.3 + rand() * 0.35,
        0.24,
        { rough: 0.9, rot: [rand(), rand(), rand()] },
      )
  }
}
const leaf = new T.IcosahedronGeometry(0.5, 0)

// ---- Light ----
// Four numbers per corner: the light of every bulb within range, blocked by walls and darker near corners, and a mark for plated surfaces.
export function bake(g: T.BufferGeometry, bulbs: Bulb[], st: Style, mask: Mask) {
  const P = g.getAttribute('position').array,
    N = g.getAttribute('normal').array,
    surf = g.getAttribute('surf').array as Float32Array,
    out = new Float32Array((P.length / 3) * 4),
    // Flat numbers: this loop runs tens of millions of times.
    lamps = new Float32Array(
      bulbs.flatMap((b) => {
        const c = new T.Color(b.color)
        return [b.x, b.y, b.z, b.range, b.power, c.r, c.g, c.b]
      }),
    ),
    warm = new T.Color(st.lamp).lerp(new T.Color(0xffffff), 0.5),
    bright = 1.15 * (st.bright ?? 1)
  // Most lamps are far from most corners, so each 4 m tile keeps its own short list.
  const tiles = new Map<number, number[]>()
  const around = (x: number, z: number) => {
    const i = Math.floor(x / 4),
      j = Math.floor(z / 4),
      key = i * 4096 + j
    let list = tiles.get(key)
    if (!list) {
      list = bulbs.flatMap((b, n) =>
        Math.hypot(Math.max(0, Math.abs(b.x - i * 4 - 2) - 2), Math.max(0, Math.abs(b.z - j * 4 - 2) - 2)) <
        b.range
          ? [n]
          : [],
      )
      tiles.set(key, list)
    }
    return list
  }
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i],
      y = P[i + 1],
      z = P[i + 2],
      nx = N[i],
      ny = N[i + 1],
      nz = N[i + 2],
      fx = x + nx * mask.cell * 1.3,
      fz = z + nz * mask.cell * 1.3
    const near = mask.wall(fx, fz),
      shade =
        (0.55 + 0.45 * Math.min(1, near / (mask.cell * 6))) *
        (ny < -0.5 ? 0.75 : 1) *
        (0.72 + 0.28 * Math.min(1, y / 0.5 + Math.max(0, ny)))
    let r = st.ambient * shade * warm.r,
      q = st.ambient * shade * warm.g,
      b = st.ambient * shade * warm.b
    const list = around(x, z)
    for (let m = 0; m < list.length; m++) {
      const j = list[m] * 8,
        range = lamps[j + 3],
        dx = lamps[j] - x,
        dy = lamps[j + 1] - y,
        dz = lamps[j + 2] - z,
        ll = dx * dx + dy * dy + dz * dz
      if (ll > range * range) continue
      const dot = nx * dx + ny * dy + nz * dz
      if (dot < 0 && dot * dot > ll * 0.111) continue
      const l = Math.sqrt(ll),
        w = 1 - l / range
      let k = lamps[j + 4] * ((dot / (l + 0.05)) * 0.75 + 0.25) * w * w * shade * bright
      if (k < 0.008) continue
      k *= mask.clear(fx, fz, lamps[j], lamps[j + 2])
      r += lamps[j + 5] * k
      q += lamps[j + 6] * k
      b += lamps[j + 7] * k
    }
    const o = (i / 3) * 4
    out[o] = r
    out[o + 1] = q
    out[o + 2] = b
    if (surf[i] > 1.5) {
      surf[i] -= plated
      out[o + 3] = 1
    }
  }
  return out
}
// The floor plan as a raster with the distance to the nearest wall.
export class Mask {
  cell: number
  private x0 = Infinity
  private z0 = Infinity
  private w: number
  private h: number
  private far: Float32Array
  private own: Uint8Array
  constructor(d: Deck, big: boolean) {
    this.cell = big ? 0.4 : 0.15
    let x1 = -Infinity,
      z1 = -Infinity
    for (const q of d.zones) {
      const r = (q.r ?? Math.hypot(q.w!, q.d!) / 2) + 1
      this.x0 = Math.min(this.x0, q.x - r)
      x1 = Math.max(x1, q.x + r)
      this.z0 = Math.min(this.z0, q.z - r)
      z1 = Math.max(z1, q.z + r)
    }
    const w = (this.w = Math.ceil((x1 - this.x0) / this.cell)),
      h = (this.h = Math.ceil((z1 - this.z0) / this.cell)),
      f = (this.far = new Float32Array(w * h)),
      own = (this.own = new Uint8Array(w * h))
    for (const [n, q] of d.zones.entries()) {
      const r = q.r ?? Math.hypot(q.w!, q.d!) / 2,
        i0 = Math.max(0, Math.floor((q.x - r - this.x0) / this.cell)),
        i1 = Math.min(w - 1, Math.ceil((q.x + r - this.x0) / this.cell)),
        j0 = Math.max(0, Math.floor((q.z - r - this.z0) / this.cell)),
        j1 = Math.min(h - 1, Math.ceil((q.z + r - this.z0) / this.cell))
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++)
          if (inZone(q, this.x0 + (i + 0.5) * this.cell, this.z0 + (j + 0.5) * this.cell)) {
            f[j * w + i] = 99
            own[j * w + i] = n + 1
          }
    }
    // Two sweeps give a good enough distance.
    const c = this.cell
    for (let j = 1; j < h; j++)
      for (let i = 1; i < w - 1; i++)
        f[j * w + i] = Math.min(
          f[j * w + i],
          f[j * w + i - 1] + c,
          f[(j - 1) * w + i] + c,
          f[(j - 1) * w + i - 1] + c * 1.414,
          f[(j - 1) * w + i + 1] + c * 1.414,
        )
    for (let j = h - 2; j >= 0; j--)
      for (let i = w - 2; i > 0; i--)
        f[j * w + i] = Math.min(
          f[j * w + i],
          f[j * w + i + 1] + c,
          f[(j + 1) * w + i] + c,
          f[(j + 1) * w + i + 1] + c * 1.414,
          f[(j + 1) * w + i - 1] + c * 1.414,
        )
  }
  wall(x: number, z: number) {
    const i = Math.floor((x - this.x0) / this.cell),
      j = Math.floor((z - this.z0) / this.cell)
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.far[j * this.w + i]
  }
  // Follows lines of sight all around and reports every zone and place they pass.
  look(x: number, z: number, lines: number, see: (zone: number, x: number, z: number) => void) {
    for (let i = 0; i < lines; i++) {
      const a = (i / lines) * 6.283185,
        dx = Math.sin(a),
        dz = Math.cos(a)
      for (let s = 0, miss = 0; s < 400;) {
        const px = x + dx * s,
          pz = z + dz * s,
          f = this.wall(px, pz)
        if (f > 0) {
          const n =
            this.own[Math.floor((pz - this.z0) / this.cell) * this.w + Math.floor((px - this.x0) / this.cell)]
          if (n) see(n - 1, px, pz)
        } else if (++miss > 2) break
        s += Math.max(this.cell, Math.min(3, f * 0.9))
      }
    }
  }
  // 1 with a free line, less when it only brushes a corner, 0 behind a wall. Steps grow in open space.
  clear(ax: number, az: number, bx: number, bz: number) {
    const dx = bx - ax,
      dz = bz - az,
      l = Math.hypot(dx, dz)
    let miss = 0
    for (let s = this.cell; s < l;) {
      const f = this.wall(ax + (dx * s) / l, az + (dz * s) / l)
      if (f <= 0 && s > this.cell * 2 && ++miss > 2) return 0
      s += Math.max(this.cell, f * 0.9)
    }
    return 1 - miss * 0.33
  }
}
