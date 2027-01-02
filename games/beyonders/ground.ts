// A planet surface: terrain, buildings, paths, plants and everything that blocks a step or a shot.
// Pure and deterministic. The server and every client build the same ground from the same id.
import { rng } from '../common/net'
import { planets, type Kind, type PlanetId, type Solid, type Spot } from './data'
import { seaTown, styles, town } from './ground-build'
import { SolidKit, rail, type Kit } from './ground-kit'
import { Noise, mix, smooth } from './ground-noise'
import { shapes, type Mark, type Shape } from './ground-shape'
import { padSite, sites as siteBuilders } from './ground-sites'

type Point = { x: number; z: number }
type Post = { x: number; z: number; yaw: number; y?: number }
export type Town = {
  id: string
  name: string
  x: number
  z: number
  r: number
  beacon: Point
  cage: Point
  vault: Point
  relays: Point[]
  guards: Post[]
  folk: Post[]
  patrol: Point[]
}
export type Site = {
  id: string
  name: string
  kind: 'pad' | 'outpost' | 'wreck' | 'ruin' | 'camp' | 'nest' | 'wonder'
  x: number
  z: number
  r: number
  posts: Post[]
}
// One building job. The client replays it with a Clay kit.
export type Work = {
  group: string
  x: number
  y: number
  z: number
  yaw: number
  seed: number
  r: number
  draw: (k: Kit, r: () => number) => void
}

// Plants and rocks. `r` and `h` describe the solid core at scale 1, 0 is walk-through.
export const flora = {
  oak: { r: 0.45, h: 6 },
  poplar: { r: 0.3, h: 7 },
  bush: { r: 0, h: 0 },
  boulder: { r: 1.15, h: 1.3 },
  cactus: { r: 0.35, h: 4 },
  deadtree: { r: 0.3, h: 5 },
  spire: { r: 1.5, h: 9 },
  scrub: { r: 0, h: 0 },
  giant: { r: 3, h: 60 },
  mid: { r: 0.4, h: 9 },
  fern: { r: 0, h: 0 },
  log: { r: 0, h: 0 },
  shroom: { r: 0, h: 0 },
  palm: { r: 0.28, h: 7 },
  stack: { r: 4.2, h: 16 },
  reed: { r: 0, h: 0 },
  basalt: { r: 1.5, h: 4 },
  shard: { r: 0.8, h: 3 },
  charred: { r: 0.3, h: 5 },
  pine: { r: 0.35, h: 8 },
  icespike: { r: 0.8, h: 4 },
  iceberg: { r: 1.9, h: 2.4 },
  crown: { r: 0, h: 0 }, // a mass of leaves high in the great tree
} as const
export type FloraId = keyof typeof flora
export const floraIds = Object.keys(flora) as FloraId[]
export type Plant = { kind: FloraId; x: number; y: number; z: number; s: number; yaw: number }

export const step = 4, // metres between height samples
  half = 1280,
  side = (half * 2) / step + 1
const cell = 12,
  cells = Math.ceil((half * 2) / cell)
const limit = 1150
const climb = 0.55

export class Ground {
  size = 2400
  water: number | null
  lava: boolean
  pad: { x: number; z: number; yaw: number }
  towns: Town[] = []
  sites: Site[] = []
  spots: Spot[] = []
  nests: { kind: Kind; x: number; z: number; r: number; n: number }[] = []
  works: Work[] = []
  plants: Plant[] = []
  heights = new Float32Array(side * side)
  roads = new Uint8Array(side * side) // 0..255 worn path, 66 is town ground, 255 paving
  shape: Shape
  private grid: (Solid[] | undefined)[] = []
  private noise: Noise

  done = false
  private job: Generator<void>
  constructor(
    readonly id: PlanetId,
    now = true,
  ) {
    const p = planets[id]
    this.noise = new Noise(p.seed)
    const s = (this.shape = shapes[id](this.noise))
    this.water = s.water
    this.lava = s.lava
    const pad = s.marks.find((m) => m.kind === 'pad')!
    this.pad = { x: pad.x, z: pad.z, yaw: pad.yaw ?? 0 }
    this.job = this.work(s)
    if (now) this.run()
  }
  // Builds for a few milliseconds at a time, or to the end. Says whether everything stands.
  run(ms = Infinity) {
    const until = performance.now() + ms
    while (!this.done) {
      if (this.job.next().done) this.done = true
      else if (performance.now() > until) break
    }
    return this.done
  }
  private *work(s: Shape) {
    const h = this.heights
    for (let j = 0, i = 0; j < side; j++) {
      for (let k = 0; k < side; k++) h[i++] = s.raw(k * step - half, j * step - half)
      yield
    }
    this.keep = new Float32Array(side * side)
    yield* this.level(s)
    yield* this.lay(s)
    this.keep = undefined
    yield* this.build(s)
  }
  // Flat ground for towns and sites.
  private *level(s: Shape) {
    for (const m of [...s.marks].reverse()) {
      yield
      if (m.raw) continue
      const soft = m.soft ?? 40
      m.y ??= Math.max(
        (s.water ?? -999) + 3,
        s.raw(m.x, m.z) * 0.5 +
          (s.raw(m.x + m.r, m.z) + s.raw(m.x - m.r, m.z) + s.raw(m.x, m.z + m.r) + s.raw(m.x, m.z - m.r)) / 8,
      )
      this.stamp(m.x, m.z, m.r + soft, (d, i) => {
        const k = smooth(m.r + soft, m.r, d)
        this.heights[i] = mix(this.heights[i], m.y!, k)
        this.keep![i] = Math.max(this.keep![i], smooth(m.r + 14, m.r, d))
        if (m.kind === 'town') this.roads[i] = Math.max(this.roads[i], 66 * smooth(m.r + 12, m.r - 4, d))
        else if (m.kind !== 'nest' && m.r < 64)
          this.roads[i] = Math.max(this.roads[i], 80 * smooth(m.r, m.r * 0.3, d))
      })
    }
  }
  private keep?: Float32Array // 1 where a town or site has set the level
  private stamp(
    x: number,
    z: number,
    r: number,
    each: (d: number, i: number, px: number, pz: number) => void,
  ) {
    const a = Math.max(0, Math.ceil((x - r + half) / step)),
      b = Math.min(side - 1, Math.floor((x + r + half) / step)),
      c = Math.max(0, Math.ceil((z - r + half) / step)),
      e = Math.min(side - 1, Math.floor((z + r + half) / step))
    for (let j = c; j <= e; j++)
      for (let i = a; i <= b; i++) {
        const px = i * step - half,
          pz = j * step - half,
          d = Math.hypot(px - x, pz - z)
        if (d <= r) each(d, j * side + i, px, pz)
      }
  }
  // Worn paths between places. They cut through steep ground and cross gaps on bridges.
  private *lay(s: Shape) {
    const mark = (id: string) => s.marks.find((m) => m.id === id)!
    const port = (m: Mark, to: Mark) => {
      const dx = to.x - m.x,
        dz = to.z - m.z
      if (m.kind === 'town') {
        // Towns have gates on their four axes.
        const flat = Math.abs(dx) > Math.abs(dz),
          ux = flat ? Math.sign(dx) : 0,
          uz = flat ? 0 : Math.sign(dz)
        return { x: m.x + ux * 84, z: m.z + uz * 84, ux, uz }
      }
      const l = Math.hypot(dx, dz),
        out = Math.max(6, m.r - 12)
      return { x: m.x + (dx / l) * out, z: m.z + (dz / l) * out, ux: dx / l, uz: dz / l }
    }
    for (const m of s.marks)
      if (m.kind === 'town' && !m.raw)
        for (const [ux, uz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          for (let d = 0; d < 96; d += 3) this.pave(m.x + ux * d, m.z + uz * d, 3.4, 7, 255)
    for (const m of s.marks) if (m.kind === 'town' && !m.raw) this.pave(m.x, m.z, 15, 19, 255)
    for (const [from, to, bend = 0] of s.roads) {
      yield
      const A = mark(from),
        B = mark(to),
        a = port(A, B),
        b = port(B, A),
        len = Math.hypot(b.x - a.x, b.z - a.z),
        grip = Math.min(140, len * 0.33),
        nx = -(b.z - a.z) / len,
        nz = (b.x - a.x) / len,
        n = Math.ceil(len / 3.4)
      const px: number[] = [],
        pz: number[] = [],
        ph: number[] = []
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          u = 1 - t,
          k0 = u * u * u,
          k1 = 3 * u * u * t,
          k2 = 3 * u * t * t,
          k3 = t * t * t,
          sway = Math.sin(t * Math.PI) * (bend + 10 * Math.sin(t * 9 + bend))
        px.push(a.x * k0 + (a.x + a.ux * grip) * k1 + (b.x + b.ux * grip) * k2 + b.x * k3 + nx * sway)
        pz.push(a.z * k0 + (a.z + a.uz * grip) * k1 + (b.z + b.uz * grip) * k2 + b.z * k3 + nz * sway)
        ph.push(this.height(px[i], pz[i]))
      }
      const raw = ph.slice()
      // Smooth, then limit the grade from both ends.
      for (let pass = 0; pass < 3; pass++) {
        const old = ph.slice()
        for (let i = 1; i < n; i++) {
          let sum = 0,
            c = 0
          for (let q = Math.max(0, i - 6); q <= Math.min(n, i + 6); q++) {
            sum += old[q]
            c++
          }
          ph[i] = sum / c
        }
      }
      const wet = (s.water ?? -1e9) + 2.2
      for (let i = 1; i < n; i++) ph[i] = Math.max(ph[i], wet)
      const fore = ph.slice(),
        back = ph.slice()
      for (let i = 1; i <= n; i++) fore[i] = Math.min(fore[i - 1] + 1.1, Math.max(fore[i - 1] - 1.1, fore[i]))
      back[n] = ph[n]
      for (let i = n - 1; i >= 0; i--)
        back[i] = Math.min(back[i + 1] + 1.1, Math.max(back[i + 1] - 1.1, back[i]))
      for (let i = 0; i <= n; i++) ph[i] = mix(fore[i], back[i], i / n)
      const gap = raw.map((h, i) => h < wet - 1.6 || h < ph[i] - 7)
      const runs: [number, number][] = []
      for (let i = 1; i < n; i++)
        if (gap[i]) {
          let e = i
          while (e < n - 1 && (gap[e + 1] || gap[Math.min(n - 1, e + 2)] || gap[Math.min(n - 1, e + 3)])) e++
          runs.push([Math.max(0, i - 2), Math.min(n, e + 2)])
          i = e + 1
        }
      const spanned = new Uint8Array(n + 1)
      for (const [i, e] of runs) for (let q = i + 1; q < e; q++) spanned[q] = 1
      for (let i = 0; i <= n; i++) {
        if (spanned[i]) continue
        this.stamp(px[i], pz[i], 15, (d, at) => {
          const k = smooth(13, 4.5, d)
          // Towns and sites keep the level they already have.
          this.heights[at] = mix(this.heights[at], ph[i], k * 0.6 * (1 - this.keep![at]))
        })
        this.pave(px[i], pz[i], 2.2, 5.2, 205)
      }
      for (const [i, e] of runs) this.bridge(px[i], pz[i], ph[i], px[e], pz[e], ph[e])
    }
  }
  private pave(x: number, z: number, inner: number, outer: number, v: number) {
    this.stamp(x, z, outer, (d, i) => (this.roads[i] = Math.max(this.roads[i], v * smooth(outer, inner, d))))
  }
  private bridge(ax: number, az: number, ah: number, bx: number, bz: number, bh: number) {
    const len = Math.hypot(bx - ax, bz - az),
      st = styles[this.id],
      q = st.skin
    this.works.push({
      group: 'bridge',
      x: ax,
      y: 0,
      z: az,
      yaw: Math.atan2(ax - bx, az - bz),
      seed: 5,
      r: len,
      draw(k) {
        const n = Math.max(2, Math.round(len / 4)),
          arch = Math.min(2.4, len * 0.04),
          at = (t: number) => mix(ah, bh, t) + 0.12 + Math.sin(t * Math.PI) * arch
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n,
            y = at(t),
            z = -t * len
          k.box(q.wall2, 0, y - 0.35, z, 6, 0.7, len / n + 0.25, { rough: 0.8, solid: true }).box(
            q.trim,
            0,
            y + 0.02,
            z,
            0.3,
            0.05,
            len / n,
            { rough: 0.6 },
          )
          for (const a of [-1, 1]) rail(k, a * 2.8, z + len / n / 2, a * 2.8, z - len / n / 2, y, q.trim)
        }
        for (const a of [-1, 1]) {
          k.curve(
            q.wall,
            [
              [a * 3.2, at(0) - 5, 2],
              [a * 3.2, at(0.5) - 1.5, -len / 2],
              [a * 3.2, at(1) - 5, -len - 2],
            ],
            [0.9, 0.55, 0.9],
            { rough: 0.8 },
          )
          for (const t of [0, 1])
            k.box(q.wall, a * 3.3, at(t) + 0.9, -t * len, 1.1, 3.6, 1.1, {
              rough: 0.7,
              solid: true,
              bevel: 0.1,
            }).box(st.lamp, a * 3.3, at(t) + 2.85, -t * len, 0.6, 0.35, 0.6, { glow: 2.6 })
        }
      },
    })
  }
  private *build(s: Shape) {
    const { id } = this,
      p = planets[id]
    this.grid = new Array(cells * cells)
    const all = s.marks.map((m, i): Work => {
      const y = m.raw ? Math.max(this.height(m.x, m.z), this.water ?? -999) : m.y!
      const draw = (k: Kit, r: () => number) => {
        if (m.kind === 'town') (m.raw ? seaTown : town)(k, id, id + ':' + i, i, r)
        else if (m.kind === 'pad') padSite(k, id)
        else siteBuilders[id][m.id](k, r, m)
      }
      return {
        group: m.kind === 'town' ? id + ':' + i : m.id,
        x: m.x,
        y,
        z: m.z,
        yaw: m.kind === 'town' ? 0 : (m.yaw ?? 0),
        seed: p.seed + i * 97,
        r: m.r,
        draw,
      }
    })
    this.works.unshift(...all)
    const made = new Map<Work, SolidKit>()
    for (const w of this.works) {
      yield
      const k = new SolidKit((x, z) => this.height(x, z))
      Object.assign(k, { x: w.x, y: w.y, z: w.z, yaw: w.yaw })
      w.draw(k, rng(w.seed))
      made.set(w, k)
      for (const o of k.solids) this.add(o)
      for (const q of k.plants) this.plant(q.kind as FloraId, q.x, q.z, q.s, q.x * 7, q.y)
    }
    yield* this.scatter(s)
    yield
    const dry = (this.water ?? -999) + 0.5
    const posts = (list: SolidKit['posts'], kind: string) =>
      list
        .filter((q) => q.kind === kind)
        .map((q) => {
          const [x, z] = this.clear(q.x, q.z, q.y)
          return { x, z, yaw: q.yaw, y: this.floor(x, z, q.y + 0.4) }
        })
        .filter((q) => q.y > dry && !this.blocked(q.x, q.z, q.y + climb, q.y + 1.8, 0.4))
    for (const [i, m] of s.marks.entries()) {
      yield
      const k = made.get(all[i])!
      if (m.kind === 'town') {
        // One merchant and one vault per town answer to its id.
        for (const kind of ['buyer', 'vault'] as const)
          k.spots.find((q) => q.kind === kind)!.id = kind + ':' + id + ':' + i
        k.spots = k.spots.filter((q) => q.kind !== 'buyer' || q.id)
      }
      this.spots.push(...k.spots)
      const first = (kind: string) => {
        const q = k.spots.find((v) => v.kind === kind)!
        return { x: q.x, z: q.z }
      }
      if (m.kind === 'town')
        this.towns.push({
          id: id + ':' + i,
          name: p.towns[i],
          x: m.x,
          z: m.z,
          r: m.r,
          beacon: first('beacon'),
          cage: first('cage'),
          vault: first('vault'),
          relays: k.spots.filter((q) => q.kind === 'relay').map(({ x, z }) => ({ x, z })),
          guards: posts(k.posts, 'guard'),
          folk: posts(k.posts, 'folk'),
          patrol: posts(k.posts, 'patrol').map(({ x, z }) => ({ x, z })),
        })
      else {
        // Hostile guards take the first seven posts of a camp, so every site has enough of them.
        const found = posts(
          k.posts.filter((q) => q.kind !== 'patrol').map((q) => ({ ...q, kind: 'post' as const })),
          'post',
        )
        for (let q = 1; found.length < 8 && q < 160; q++) {
          const d = m.r * 0.9 * Math.sqrt((q % 40) / 40 + 0.05),
            x = m.x + Math.cos(q * 2.4) * d,
            z = m.z + Math.sin(q * 2.4) * d,
            y = Math.max(this.height(x, z), all[i].y)
          if (this.height(x, z) < dry && m.kind !== 'wreck') continue
          found.push(...posts([{ kind: 'post', x, y, z, yaw: q }], 'post'))
        }
        this.sites.push({
          id: m.id,
          name: m.name,
          kind: m.kind,
          x: m.x,
          z: m.z,
          r: m.r,
          posts: found,
        })
      }
    }
    let count = 0
    for (const q of this.spots) {
      q.id ||= q.kind + ':' + count++
      const [x, z] = this.clear(q.x, q.z, q.y!)
      q.x = x
      q.z = z
      q.y = this.floor(x, z, q.y! + 0.5)
    }
    this.herds(s)
  }
  private herds(s: Shape) {
    const kinds: Record<PlanetId, [Kind, Kind]> = {
      solace: ['grazer', 'flier'],
      kharat: ['worm', 'crawler'],
      veyra: ['prowler', 'flier'],
      nerith: ['crawler', 'flier'],
      morrow: ['crawler', 'crawler'],
      hyoth: ['prowler', 'grazer'],
    }
    const [main, other] = kinds[this.id],
      r = rng(planets[this.id].seed + 5)
    for (const m of s.marks)
      if (m.kind === 'nest')
        this.nests.push({ kind: main, x: m.x, z: m.z, r: m.r, n: main === 'worm' ? 1 : 6 })
    for (let i = 0; i < 300 && this.nests.length < 7; i++) {
      const x = (r() - 0.5) * 2000,
        z = (r() - 0.5) * 2000,
        kind = this.nests.length % 2 ? other : main
      if (
        s.marks.some((m) => Math.hypot(m.x - x, m.z - z) < m.r + 90) ||
        this.nests.some((n) => Math.hypot(n.x - x, n.z - z) < 300)
      )
        continue
      if (kind !== 'flier' && this.height(x, z) < (this.water ?? -999) + 1) continue
      if (kind === 'worm' && s.mask(x, z, this.height(x, z)) > 0.05) continue
      this.nests.push({
        kind,
        x,
        z,
        r: kind === 'flier' ? 90 : 55,
        n: kind === 'worm' ? 1 : kind === 'flier' ? 7 : 4,
      })
    }
  }
  private plant(kind: FloraId, x: number, z: number, s: number, yaw: number, y = this.height(x, z)) {
    const f = flora[kind]
    this.plants.push({ kind, x, y, z, s, yaw })
    if (f.r) this.add({ x, z, y0: y - 2, y1: y + f.h * s, r: f.r * s })
  }
  private *scatter(s: Shape) {
    const { id, noise: n } = this,
      r = rng(planets[id].seed + 77),
      gapSize = id === 'veyra' ? 13 : 15,
      dry = (this.water ?? -999) + 1.2
    for (let gz = -1200; gz < 1200; gz += gapSize) {
      yield
      for (let gx = -1200; gx < 1200; gx += gapSize) {
        const x = gx + r() * gapSize,
          z = gz + r() * gapSize,
          u = r(),
          v = r(),
          q = r(),
          yaw = r() * 6.28,
          y = this.height(x, z)
        if (this.roads[this.index(x, z)] > 24) continue
        const slope = Math.hypot(this.height(x + 2, z) - y, this.height(x, z + 2) - y) / 2,
          wood = n.fbm(x / 170 + 60, z / 170, 2),
          room = (pad: number) =>
            s.marks.every(
              (m) =>
                Math.abs(m.x - x) > m.r + pad ||
                Math.abs(m.z - z) > m.r + pad ||
                Math.hypot(m.x - x, m.z - z) > m.r + pad,
            )
        let kind: FloraId | undefined,
          size = 0.75 + v * 0.6
        if (id === 'nerith') {
          if (y < -3 && y > -16 && u < 0.03 && room(40)) [kind, size] = ['stack', 0.8 + v * 1.3]
          else if (y > dry)
            kind = u < 0.34 && slope < 0.6 ? 'palm' : u < 0.5 ? 'bush' : u < 0.6 ? 'boulder' : undefined
        } else if (y < dry) {
          if (id === 'solace' && y > -1 && u < 0.5) kind = 'reed'
          else if (id === 'veyra' && y > -1 && u < 0.5) kind = 'fern'
        } else if (id === 'solace') {
          const grove = smooth(0, 0.2, wood)
          if (slope < 0.75 && u < 0.05 + grove * 0.55) kind = q < 0.78 ? 'oak' : 'poplar'
          else if (u > 0.9 - grove * 0.2) kind = 'bush'
          else if (u > 0.86 - slope * 0.2) kind = 'boulder'
        } else if (id === 'kharat') {
          const rock = s.mask(x, z, y)
          if (rock > 0.3)
            kind =
              u < 0.05
                ? 'spire'
                : u < 0.16
                  ? 'boulder'
                  : u < 0.22
                    ? 'deadtree'
                    : u < 0.3
                      ? 'scrub'
                      : undefined
          else if (wood > 0.05)
            kind = u < 0.06 ? 'cactus' : u < 0.17 ? 'scrub' : u < 0.2 ? 'boulder' : undefined
          else if (u < 0.016) kind = 'boulder'
        } else if (id === 'veyra') {
          if (u < 0.05 && slope < 0.9 && room(14)) [kind, size] = ['giant', 0.8 + v * 0.75]
          else if (u < 0.2) kind = 'mid'
          else if (u < 0.44) kind = 'fern'
          else if (u < 0.53) kind = 'bush'
          else if (u < 0.56) kind = 'log'
          else if (u < 0.6) kind = 'shroom'
          else if (u < 0.64) kind = 'boulder'
        } else if (id === 'morrow') {
          if (u < 0.05 + 0.2 * smooth(0.05, 0.25, wood)) kind = 'basalt'
          else if (u < 0.32 && wood < -0.05) kind = 'shard'
          else if (u > 0.93) kind = 'charred'
          else if (u > 0.87) kind = 'boulder'
        } else {
          const blue = s.mask(x, z, y)
          if (blue > 0.4) kind = u < 0.07 ? 'icespike' : u < 0.1 ? 'iceberg' : undefined
          else if (slope < 0.8 && u < 0.03 + 0.5 * smooth(0.02, 0.2, wood)) kind = 'pine'
          else if (u > 0.95) kind = 'boulder'
          else if (u > 0.935) kind = 'iceberg'
        }
        if (
          kind &&
          (flora[kind].r === 0 || !this.blocked(x, z, y - 1, y + 3, flora[kind].r * size + 1.4)) &&
          (kind === 'stack' || room(-6))
        )
          this.plant(kind, x, z, size, yaw)
      }
    }
  }
  // Nudges a standing place out of walls.
  private clear(x: number, z: number, y: number): [number, number] {
    for (let d = 0; d < 6; d += 0.5)
      for (let i = 0; i < (d ? 12 : 1); i++) {
        const px = x + Math.cos(i * 0.5236) * d,
          pz = z + Math.sin(i * 0.5236) * d,
          f = this.floor(px, pz, y + 0.4)
        if (Math.abs(f - y) < 1.4 && !this.blocked(px, pz, f + climb, f + 1.8, 0.45)) return [px, pz]
      }
    return [x, z]
  }

  // ---- Queries ----
  index(x: number, z: number) {
    const i = Math.min(side - 1, Math.max(0, Math.round((x + half) / step))),
      j = Math.min(side - 1, Math.max(0, Math.round((z + half) / step)))
    return j * side + i
  }
  // Same two triangles per quad as the mesh.
  height(x: number, z: number) {
    const h = this.heights,
      u = Math.min(side - 1.001, Math.max(0, (x + half) / step)),
      v = Math.min(side - 1.001, Math.max(0, (z + half) / step)),
      i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      k = j * side + i,
      p = h[k],
      q = h[k + side + 1]
    return a > b
      ? p + (h[k + 1] - p) * a + (q - h[k + 1]) * b
      : p + (h[k + side] - p) * b + (q - h[k + side]) * a
  }
  private cellAt(v: number) {
    return Math.min(cells - 1, Math.max(0, Math.floor((v + half) / cell)))
  }
  private add(s: Solid) {
    const reach = s.r ?? Math.hypot(s.w!, s.d!) / 2
    // Turned boxes only go into the cells their real outline can touch.
    const c = Math.abs(Math.cos(s.yaw ?? 0)),
      q = Math.abs(Math.sin(s.yaw ?? 0)),
      ex = s.r ? reach : (s.w! * c + s.d! * q) / 2,
      ez = s.r ? reach : (s.w! * q + s.d! * c) / 2
    for (let j = this.cellAt(s.z - ez); j <= this.cellAt(s.z + ez); j++)
      for (let i = this.cellAt(s.x - ex); i <= this.cellAt(s.x + ex); i++)
        (this.grid[j * cells + i] ??= []).push(s)
  }
  solids(x: number, z: number, r: number): Solid[] {
    const out: Solid[] = [],
      a = this.cellAt(x - r),
      b = this.cellAt(x + r),
      c = this.cellAt(z - r),
      e = this.cellAt(z + r)
    for (let j = c; j <= e; j++)
      for (let i = a; i <= b; i++) {
        const list = this.grid[j * cells + i]
        if (list)
          for (const s of list)
            if (touches(s, x, z, r) && (a === b && c === e ? true : !out.includes(s))) out.push(s)
      }
    return out
  }
  floor(x: number, z: number, feet: number) {
    let top = this.height(x, z)
    const list = this.grid[this.cellAt(z) * cells + this.cellAt(x)]
    if (list)
      for (const s of list)
        if (s.y1 > top && s.y1 <= feet + climb && !s.thin && touches(s, x, z, 0.12)) top = s.y1
    return top
  }
  blocked(x: number, z: number, y0: number, y1: number, r: number) {
    const a = this.cellAt(x - r),
      b = this.cellAt(x + r),
      c = this.cellAt(z - r),
      e = this.cellAt(z + r)
    for (let j = c; j <= e; j++)
      for (let i = a; i <= b; i++) {
        const list = this.grid[j * cells + i]
        if (list) for (const s of list) if (s.y0 < y1 && s.y1 > y0 && touches(s, x, z, r)) return true
      }
    return false
  }
  slide(from: { x: number; y: number; z: number }, to: { x: number; z: number }, r: number, h: number) {
    let x = Math.min(limit, Math.max(-limit, to.x)),
      z = Math.min(limit, Math.max(-limit, to.z))
    const low = from.y + climb,
      high = from.y + h
    // Ground that is too steep to walk pushes back along the slope. Jumps clear low ledges.
    const ground = this.height(x, z)
    if (from.y < ground + 0.4 && ground > this.height(from.x, from.z) && this.floor(x, z, from.y) <= ground) {
      const gx = (this.height(x + 1, z) - this.height(x - 1, z)) / 2,
        gz = (this.height(x, z + 1) - this.height(x, z - 1)) / 2,
        g = Math.hypot(gx, gz)
      if (g > 1.25) {
        const mx = x - from.x,
          mz = z - from.z,
          up = (mx * gx + mz * gz) / g
        if (up > 0) {
          x -= (gx / g) * up
          z -= (gz / g) * up
        }
      }
    }
    for (let pass = 0; pass < 4; pass++) {
      let hit = false
      const a = this.cellAt(x - r),
        b = this.cellAt(x + r),
        c = this.cellAt(z - r),
        e = this.cellAt(z + r)
      for (let j = c; j <= e; j++)
        for (let i = a; i <= b; i++) {
          const list = this.grid[j * cells + i]
          if (!list) continue
          for (const s of list) {
            if (s.y0 >= high || s.y1 <= low || !touches(s, x, z, r - 0.001)) continue
            hit = true
            if (s.r) {
              let dx = x - s.x,
                dz = z - s.z,
                d = Math.hypot(dx, dz)
              if (d < 1e-4) [dx, dz, d] = [1, 0, 1]
              x = s.x + (dx / d) * (s.r + r)
              z = s.z + (dz / d) * (s.r + r)
              continue
            }
            const cs = Math.cos(s.yaw ?? 0),
              sn = Math.sin(s.yaw ?? 0),
              lx = (x - s.x) * cs - (z - s.z) * sn,
              lz = (x - s.x) * sn + (z - s.z) * cs,
              hw = s.w! / 2,
              hd = s.d! / 2,
              nx = Math.max(-hw, Math.min(hw, lx)),
              nz = Math.max(-hd, Math.min(hd, lz))
            let px = lx,
              pz = lz
            const ox = lx - nx,
              oz = lz - nz,
              o = Math.hypot(ox, oz)
            if (o > 1e-5) {
              px = nx + (ox / o) * r
              pz = nz + (oz / o) * r
            } else if (hw - Math.abs(lx) < hd - Math.abs(lz)) px = (lx < 0 ? -1 : 1) * (hw + r)
            else pz = (lz < 0 ? -1 : 1) * (hd + r)
            x = s.x + px * cs + pz * sn
            z = s.z - px * sn + pz * cs
          }
        }
      if (!hit) return { x, z }
    }
    return this.blocked(x, z, low, high, r * 0.8) ? { x: from.x, z: from.z } : { x, z }
  }
  ray(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number) {
    const l = Math.hypot(dx, dy, dz) || 1
    dx /= l
    dy /= l
    dz /= l
    let best = max
    // Solids, cell by cell along the way.
    const flat = Math.hypot(dx, dz)
    let i = this.cellAt(x),
      j = this.cellAt(z)
    const si = dx > 0 ? 1 : -1,
      sj = dz > 0 ? 1 : -1,
      ti = Math.abs(dx) > 1e-9 ? cell / Math.abs(dx) : Infinity,
      tj = Math.abs(dz) > 1e-9 ? cell / Math.abs(dz) : Infinity
    let ni = Math.abs(dx) > 1e-9 ? ((i + (dx > 0 ? 1 : 0)) * cell - half - x) / dx : Infinity,
      nj = Math.abs(dz) > 1e-9 ? ((j + (dz > 0 ? 1 : 0)) * cell - half - z) / dz : Infinity
    for (let t = 0, guard = 0; t < best && guard++ < 400;) {
      const list = this.grid[j * cells + i]
      if (list)
        for (const s of list) {
          if (s.thin) continue
          const d = hit(s, x, y, z, dx, dy, dz)
          if (d < best) best = d
        }
      if (flat < 1e-6) break
      if (ni < nj) {
        t = ni
        ni += ti
        i += si
      } else {
        t = nj
        nj += tj
        j += sj
      }
      if (i < 0 || j < 0 || i >= cells || j >= cells) break
    }
    // Terrain: long steps high above it, short ones close to it, then a bisection.
    let t = 0,
      prev = 0
    if (y < this.height(x, z)) return 0
    while (t < best) {
      const over = y + dy * t - this.height(x + dx * t, z + dz * t)
      if (over < 0) {
        for (let k = 0; k < 9; k++) {
          const m = (prev + t) / 2
          if (y + dy * m < this.height(x + dx * m, z + dz * m)) t = m
          else prev = m
        }
        return Math.min(best, t)
      }
      prev = t
      t += Math.max(0.8, Math.min(24, over * 0.45))
    }
    return best
  }
}
function touches(s: Solid, x: number, z: number, r: number) {
  const dx = x - s.x,
    dz = z - s.z
  if (s.r) return dx * dx + dz * dz < (s.r + r) * (s.r + r)
  const c = Math.cos(s.yaw ?? 0),
    n = Math.sin(s.yaw ?? 0),
    ox = Math.max(0, Math.abs(dx * c - dz * n) - s.w! / 2),
    oz = Math.max(0, Math.abs(dx * n + dz * c) - s.d! / 2)
  return ox * ox + oz * oz < r * r || (ox === 0 && oz === 0)
}
function hit(s: Solid, x: number, y: number, z: number, dx: number, dy: number, dz: number) {
  let near = 0,
    far = Infinity
  const slab = (o: number, d: number, lo: number, hi: number) => {
    if (Math.abs(d) < 1e-9) return o >= lo && o <= hi
    const a = (lo - o) / d,
      b = (hi - o) / d
    near = Math.max(near, Math.min(a, b))
    far = Math.min(far, Math.max(a, b))
    return near <= far
  }
  if (!slab(y, dy, s.y0, s.y1)) return Infinity
  const ox = x - s.x,
    oz = z - s.z
  if (s.r) {
    const a = dx * dx + dz * dz,
      b = ox * dx + oz * dz,
      c = ox * ox + oz * oz - s.r * s.r
    if (a < 1e-9) return c < 0 ? near : Infinity
    const q = b * b - a * c
    if (q < 0) return Infinity
    near = Math.max(near, (-b - Math.sqrt(q)) / a)
    far = Math.min(far, (-b + Math.sqrt(q)) / a)
    return near <= far && far >= 0 ? near : Infinity
  }
  const c = Math.cos(s.yaw ?? 0),
    n = Math.sin(s.yaw ?? 0)
  if (!slab(ox * c - oz * n, dx * c - dz * n, -s.w! / 2, s.w! / 2)) return Infinity
  if (!slab(ox * n + oz * c, dx * n + dz * c, -s.d! / 2, s.d! / 2)) return Infinity
  return near
}
const made = new Map<PlanetId, Ground>()
export function ground(id: PlanetId): Ground {
  let g = made.get(id)
  if (!g) made.set(id, (g = new Ground(id)))
  g.run()
  return g
}
// Gets a world ready in small steps while somebody is on the way, so a landing never stops the game.
export function prepare(id: PlanetId, ms: number) {
  let g = made.get(id)
  if (!g) made.set(id, (g = new Ground(id, false)))
  return g.run(ms)
}
