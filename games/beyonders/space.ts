// One star sector: traffic, patrols, pirates, capital ships and everybody's shots.
import { clamp } from '../common/net'
import {
  hulls,
  orbitGate,
  planets,
  sectorRadius,
  shipGuns,
  stations,
  type Fit,
  type HullId,
  type PlanetId,
  type ShipGun,
  type Side,
  type V3,
  type StationId,
} from './data'
import {
  ahead,
  back,
  facing,
  flight,
  fly,
  hullGap,
  lead,
  specOf,
  steer,
  still,
  turn,
  worn,
  type Flight,
  type Spec,
  type Stick,
} from './flight'
import { bump, stationOf } from './sector'
import type { Fx, Paper, ShipShot } from './wire'

export type Story = {
  captain: { name: string; face: number; species: string; reg: string }
  card: Paper
  manifest: string[]
  real: string[] // what the crates hold
  guilty: boolean
  flaw: 'none' | 'photo' | 'permit' | 'cargo' | 'name'
  secret: boolean // hidden panel with contraband
  brave: boolean // fights when caught
}
export type Ship = {
  id: string
  hull: HullId
  side: Side
  name: string
  seed: number
  fit: Fit
  spec: Spec
  f: Flight
  hp: number
  shield: number
  lost: number
  hitAt: number
  owner?: string // player id
  stick: Stick
  ai?: 'trade' | 'patrol' | 'raid' | 'capital' | 'mark' | 'liner'
  goal?: V3
  foe?: string
  turrets: { yaw: number; pitch: number; at: number; by?: string }[]
  shotAt: number
  missileAt: number
  missiles: number
  disabled: boolean
  held: boolean
  dying: number // seconds left before the blast
  killer?: string
  inspected: boolean
  parked: boolean
  berth?: { st: StationId; pad: number } // where it stands in a hangar
  docked: boolean
  seen: boolean[] // opened crates
  looted: boolean[]
  story?: Story
  grudge: Map<string, number>
  jump?: { to: PlanetId; t: number; stage: 0 | 1 }
  hitch: number // bolts toward a target lock, 0..1
  lock?: string
  tag?: string
  repairAt: number
  boost: boolean
  bornAt: number
  secretFound?: boolean
}
type Bolt = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  left: number
  damage: number
  ion: number
  by: string
  kind: ShipShot
}
type Missile = {
  id: string
  x: number
  y: number
  z: number
  d: V3
  speed: number
  left: number
  by: string
  to: string
  damage: number
}
export type SpaceHooks = {
  random: () => number
  hostile: (a: Ship, b: Ship) => boolean
  down: (s: Ship, by: string | undefined, sky: Sky) => void // destroyed
  crippled: (s: Ship, by: string | undefined) => void
  crime: (by: string, on: Ship) => void
  felt: (s: Ship, n: number, by?: string) => void
}
export const jumpCharge = 3.4,
  jumpTime = 7.5
const names = [
  'Dusty Penguin',
  'Amber Road',
  'Third Wish',
  'Mother Lode',
  'Low Tide',
  'Honest Work',
  'Blue Margin',
  'Kettle Star',
  'Fair Exchange',
  'Lucky Nut',
  'Paper Moon',
  'Slow Comet',
  'Tall Order',
  'Nine Lives',
  'Plan B',
  'Warm Engine',
]
const firsts = [
    'Odo',
    'Lira',
    'Maks',
    'Tess',
    'Bram',
    'Ynes',
    'Corvin',
    'Dela',
    'Rusk',
    'Amina',
    'Pell',
    'Ishaan',
    'Greta',
    'Zev',
  ],
  lasts = [
    'Marrow',
    'Tull',
    'Okonjo',
    'Vance',
    'Sill',
    'Hark',
    'Quill',
    'Reyes',
    'Dusk',
    'Farrow',
    'Ngata',
    'Pike',
  ]
const goods = [
    'grain',
    'water filters',
    'machine parts',
    'textiles',
    'medicine',
    'coolant',
    'furniture',
    'musical instruments',
    'seed stock',
    'kitchen droids',
  ],
  bad = [
    'unmarked blasters',
    'stolen medicine',
    'detonators',
    'forged permits',
    'a caged prowler pup',
    'Separatist war bots, folded',
  ]
export const npcPaint: Record<Side, { base: number; second: number; accent: number; glow: number }> = {
  republic: { base: 0xe6e9ec, second: 0x3a4a63, accent: 0x2f6fd0, glow: 0x7cc4ff },
  separatist: { base: 0x3a3c42, second: 0x1c1d21, accent: 0xb32820, glow: 0xff5a3c },
  hunter: { base: 0x8d8a80, second: 0x50483c, accent: 0xc98a2e, glow: 0x8fd0ff },
  pirate: { base: 0x6e5a48, second: 0x2c2622, accent: 0xd05a20, glow: 0xff9a4a },
  free: { base: 0xa9a08c, second: 0x5f6a70, accent: 0xb5893c, glow: 0xffd28a },
}
const freePaints = [0xa9a08c, 0x7f8f8a, 0x9c6b4a, 0x6b7c93, 0xb3ab9a, 0x8a7a9a]
const kinds: ShipGun[] = ['twin', 'rapid', 'heavy', 'ion']
export const shotKind = (g: ShipGun) => kinds.indexOf(g) as ShipShot
export const gunOf = (k: number) => shipGuns[kinds[k] ?? 'twin']
export const npcFit = (hull: HullId, side: Side, seed: number, name: string): Fit => ({
  hull,
  name,
  gun: 'twin',
  levels: { engine: 0, tank: 0, shield: 0, armor: 0, power: 0 },
  paint: {
    ...npcPaint[side],
    ...(side === 'free' ? { base: freePaints[seed % freePaints.length] } : {}),
    pattern: side === 'free' && seed % 3 === 0 ? 'stripes' : 'plain',
    wear: side === 'republic' ? 0.25 : side === 'separatist' ? 0.35 : 0.7,
    decal: 0,
  },
})
let serial = 0
export class Sky {
  ships = new Map<string, Ship>()
  bolts: Bolt[] = []
  missiles: Missile[] = []
  fx: Fx[] = []
  time = 0
  wave = 60 // seconds until the next raid
  scanned = new Set<string>()
  constructor(
    readonly id: PlanetId,
    readonly hooks: SpaceHooks,
    private holder: () => Side,
  ) {
    this.populate()
  }
  make(hull: HullId, side: Side, at: V3, o: Partial<Ship> = {}): Ship {
    const seed = Math.floor(this.hooks.random() * 1e6),
      name = o.name ?? names[seed % names.length],
      fit = o.fit ?? npcFit(hull, side, seed, name),
      spec = specOf(fit),
      s: Ship = {
        id: 's' + (++serial).toString(36),
        hull,
        side,
        name,
        seed,
        fit,
        spec,
        f: flight(...at, facing(-at[0] || 0.1, 0, -at[2] - 2000), spec.fuel),
        hp: spec.hp,
        shield: spec.shield,
        lost: 0,
        hitAt: -99,
        stick: { ...still },
        turrets: Array.from({ length: hulls[hull].turrets }, () => ({ yaw: 0, pitch: 0.2, at: 0 })),
        shotAt: 0,
        missileAt: 0,
        missiles: hulls[hull].missiles,
        disabled: false,
        held: false,
        dying: 0,
        inspected: false,
        parked: false,
        docked: false,
        seen: [],
        looted: [],
        grudge: new Map(),
        hitch: 0,
        repairAt: -99,
        boost: false,
        bornAt: this.time,
        ...o,
      }
    this.ships.set(s.id, s)
    return s
  }
  private edge(): V3 {
    const a = this.hooks.random() * 6.283
    return [Math.cos(a) * 6400, (this.hooks.random() - 0.5) * 1800, Math.sin(a) * 6400]
  }
  private around(): V3 {
    return [
      (this.hooks.random() - 0.5) * 7000,
      (this.hooks.random() - 0.5) * 1600,
      (this.hooks.random() - 0.5) * 7000,
    ]
  }
  trader(at = this.around()) {
    const r = this.hooks.random,
      s = this.make(r() < 0.72 ? 'hauler' : 'shuttle', 'free', at, { ai: 'trade' })
    s.story = this.story()
    s.goal = this.lane()
    s.f.thr = 0.8
    return s
  }
  private lane(): V3 {
    const st = stationOf(this.id),
      r = this.hooks.random()
    if (st && r < 0.45) return stations[st].at
    return r < 0.75 ? orbitGate : this.edge()
  }
  story(guilty = this.hooks.random() < 0.46): Story {
    const r = this.hooks.random,
      pick = <A>(l: readonly A[]) => l[Math.floor(r() * l.length)],
      name = pick(firsts) + ' ' + pick(lasts),
      face = Math.floor(r() * 9999),
      species = pick(['Human', 'Horned', 'Tendril', 'Amphibian', 'Insectoid']),
      reg = pick(['SL', 'KH', 'VY', 'NR', 'HY']) + '-' + (1000 + Math.floor(r() * 8999)),
      worlds = Object.values(planets).map((p) => p.name),
      manifest = Array.from({ length: 6 }, () => pick(goods)),
      real = [...manifest],
      card: Paper = {
        name,
        species,
        permit: 'Trade, class ' + pick(['A', 'B', 'C']),
        expires: 412 + Math.floor(r() * 300),
        from: pick(worlds),
        to: pick(worlds),
        reg,
        face,
      },
      flaw = guilty ? pick(['photo', 'permit', 'cargo', 'name', 'cargo'] as const) : 'none'
    if (flaw === 'photo') card.face = face + 4321
    if (flaw === 'permit') card.expires = 411 - Math.floor(r() * 60)
    if (flaw === 'name') card.reg = card.reg.slice(0, 3) + (1000 + Math.floor(r() * 8999))
    if (flaw === 'cargo') for (let i = 0; i < 2; i++) real[Math.floor(r() * 6)] = pick(bad)
    return {
      captain: { name, face, species, reg },
      card,
      manifest,
      real,
      guilty,
      flaw,
      secret: guilty && r() < 0.55,
      brave: guilty && r() < 0.6,
    }
  }
  private populate() {
    const holder = this.holder(),
      r = this.hooks.random
    for (let i = 0; i < 6; i++) this.trader()
    if (holder === 'republic' || holder === 'separatist') {
      const big = this.make(
        holder === 'republic' ? 'citadel' : 'leviathan',
        holder,
        [-2100 + r() * 700, 500, -3000],
        { ai: 'capital', name: holder === 'republic' ? 'Dawn Oath' : 'Red Verdict' },
      )
      big.f.q = facing(1, 0, 0.35)
      for (let i = 0; i < 3; i++)
        this.make(holder === 'republic' ? 'talon' : 'stiletto', holder, [big.f.x + 300 * i, 700, -2600], {
          ai: 'patrol',
          name: (holder === 'republic' ? 'Blue ' : 'Needle ') + (i + 2),
        })
    }
    this.make('liner', 'free', [3600, 900, 1000], { ai: 'liner', name: 'Lumen Empress' }).f.q = facing(
      -1,
      0,
      -0.3,
    )
  }
  spawnRaid(side: Side, n: number, at: V3, foe?: string, tag?: string) {
    const list: Ship[] = []
    for (let i = 0; i < n; i++) {
      const hull: HullId =
        side === 'republic'
          ? i === 0 && n > 3
            ? 'warden'
            : 'talon'
          : side === 'separatist'
            ? i === 0 && n > 3
              ? 'scarab'
              : 'stiletto'
            : 'raider'
      const s = this.make(hull, side, [at[0] + (i % 3) * 90 - 90, at[1] + (i >> 1) * 50, at[2] + i * 60], {
        ai: 'raid',
        foe,
        tag,
        name: side === 'pirate' ? ['Rip', 'Snag', 'Grin', 'Molar', 'Hook'][i % 5] : undefined,
      })
      s.f.thr = 1
      this.fx.push(['j', s.id, 1])
      list.push(s)
    }
    return list
  }
  get players() {
    return [...this.ships.values()].filter((s) => s.owner)
  }
  // ---- Weapons ----
  muzzle(s: Ship, n: number): V3 {
    const h = hulls[s.hull],
      side = n % 2 ? 1 : -1,
      o = turn(s.f.q, side * Math.min(4, h.radius * 0.35), 0, -Math.min(h.length * 0.45, 30))
    return [s.f.x + o[0], s.f.y + o[1], s.f.z + o[2]]
  }
  fire(s: Ship, dir: V3, from: V3, scale = 1, gun: ShipGun = s.fit.gun) {
    const g = shipGuns[gun],
      k = shotKind(gun)
    this.bolts.push({
      x: from[0],
      y: from[1],
      z: from[2],
      vx: dir[0] * g.speed + s.f.vx,
      vy: dir[1] * g.speed + s.f.vy,
      vz: dir[2] * g.speed + s.f.vz,
      left: 2.1,
      damage: g.damage * scale * worn(s.spec, s.lost, 0).damage,
      ion: g.ion,
      by: s.id,
      kind: k,
    })
    this.fx.push(['l', s.id, from[0], from[1], from[2], dir[0], dir[1], dir[2], g.speed, k])
  }
  // Nose guns. The direction must stay close to where the ship points.
  shoot(s: Ship, aim: V3, scale = 1) {
    const g = shipGuns[s.fit.gun]
    if (this.time < s.shotAt || s.disabled || s.dying || s.parked) return false
    s.shotAt = this.time + 1 / g.rate
    const d = ahead(s.f.q),
      dot = aim[0] * d[0] + aim[1] * d[1] + aim[2] * d[2],
      n = Math.floor(this.time * g.rate)
    const use: V3 = dot > 0.955 ? aim : d
    const pairs = hulls[s.hull].guns > 2 ? 2 : 1
    for (let i = 0; i < pairs; i++) this.fire(s, use, this.muzzle(s, n + i), scale)
    return true
  }
  launch(s: Ship, to: Ship) {
    if (s.missiles <= 0 || this.time < s.missileAt || s.disabled) return false
    s.missiles--
    s.missileAt = this.time + 1.4
    const d = ahead(s.f.q),
      m: Missile = {
        id: 'm' + (++serial).toString(36),
        x: s.f.x + d[0] * 8,
        y: s.f.y - 2,
        z: s.f.z + d[2] * 8,
        d,
        speed: 420,
        left: 9,
        by: s.id,
        to: to.id,
        damage: 240,
      }
    this.missiles.push(m)
    this.fx.push(['m', m.id, s.id, to.id])
    return true
  }
  turret(s: Ship, n: number, aim: V3, scale: number) {
    const t = s.turrets[n]
    if (!t || this.time < t.at || s.disabled || s.dying) return false
    t.at = this.time + 0.2
    const up = n % 2 ? -1 : 1,
      h = hulls[s.hull],
      o = turn(s.f.q, 0, up * h.radius * 0.35, (Math.floor(n / 2) - 0.5) * h.length * 0.2)
    this.fire(s, aim, [s.f.x + o[0], s.f.y + o[1], s.f.z + o[2]], scale * 0.95, 'twin')
    return true
  }
  hurt(s: Ship, n: number, ion = 1, by?: string, at?: V3) {
    if (s.dying || s.docked || s.parked || n <= 0) return
    if (by) {
      this.hooks.crime(by, s)
      const from = this.ships.get(by)
      if (from && from !== s && !s.owner) {
        s.grudge.set(by, this.time + 60)
        if (s.side !== 'free' && s.side !== from.side)
          for (const o of this.ships.values())
            if (o.side === s.side && o !== s && !o.owner) o.grudge.set(by, this.time + 40)
      }
    }
    s.hitAt = this.time
    if (s.shield > 0) {
      const off = n * ion
      this.fx.push(['i', s.id, 0])
      if (s.shield >= off) {
        s.shield -= off
        return this.hooks.felt(s, n * 0.4, by)
      }
      n = (off - s.shield) / ion
      s.shield = 0
    }
    const before = s.hp / s.spec.hp
    s.hp -= n
    this.fx.push(['i', s.id, 1])
    this.hooks.felt(s, n, by)
    const k = s.hp / s.spec.hp
    // Parts come off one after another as the hull gives way, starting on the side that was hit.
    for (const line of [0.72, 0.5, 0.32, 0.16])
      if (before > line && k <= line) {
        const local = at
            ? back(s.f.q, at[0] - s.f.x, at[1] - s.f.y, at[2] - s.f.z)
            : [this.hooks.random() - 0.5, 0, 0],
          order = local[2] > hulls[s.hull].length * 0.2 ? [2, 3] : local[0] < 0 ? [0, 1, 2, 3] : [1, 0, 3, 2],
          part = [...order, 0, 1, 2, 3].find((b) => !(s.lost & (1 << b)))
        if (part !== undefined) {
          s.lost |= 1 << part
          this.fx.push(['k', s.id, part])
        }
      }
    // A ship somebody was sent for always drifts first, so it can be boarded.
    if (s.tag && hulls[s.hull].deck && !s.owner && !s.disabled && s.hp < s.spec.hp * 0.15) {
      s.hp = s.spec.hp * 0.15
      s.disabled = true
      this.hooks.crippled(s, by)
    }
    if (
      s.hp > 0 &&
      k < 0.24 &&
      !s.disabled &&
      !s.owner &&
      s.ai !== 'capital' &&
      hulls[s.hull].deck &&
      (ion > 1 || this.hooks.random() < 0.3)
    ) {
      s.disabled = true
      this.hooks.crippled(s, by)
    }
    if (s.hp <= 0) {
      s.hp = 0
      s.killer = by
      s.dying = s.ai === 'capital' ? 9 : s.owner ? 5 : 1.6 + this.hooks.random() * 1.8
      s.disabled = true
    }
  }
  nearest(s: Ship, range: number, test: (o: Ship) => boolean) {
    let best: Ship | undefined,
      low = range
    for (const o of this.ships.values()) {
      if (o === s || o.dying || o.parked || o.docked || o.jump?.stage === 1 || !test(o)) continue
      const d = Math.hypot(o.f.x - s.f.x, o.f.y - s.f.y, o.f.z - s.f.z)
      if (d < low) {
        low = d
        best = o
      }
    }
    return best
  }
  // ---- Simulation ----
  private beat = 0
  tick(dt: number) {
    this.time += dt
    this.beat++
    for (const s of [...this.ships.values()]) this.step(s, dt)
    this.shots(dt)
    if (this.beat % 30 === 0) this.keep()
  }
  private step(s: Ship, dt: number) {
    if (s.dying) {
      s.dying -= dt
      s.f.spin[2] += dt * 1.4
      s.f.spin[0] += dt * 0.3
      fly(s.f, { ...still, roll: 0.8, pitch: 0.2, drift: true }, s.spec, dt)
      if (s.dying <= 0) {
        this.ships.delete(s.id)
        this.fx.push(['e', s.id])
        // The blast reaches close neighbors.
        for (const o of this.ships.values()) {
          const d = Math.hypot(o.f.x - s.f.x, o.f.y - s.f.y, o.f.z - s.f.z),
            r = hulls[s.hull].radius * 2.5 + 30
          if (d < r) this.hurt(o, 120 * (1 - d / r), 1)
        }
        this.hooks.down(s, s.killer, this)
      }
      return
    }
    if (this.time - s.hitAt > 6 && !s.disabled)
      s.shield = Math.min(s.spec.shield, s.shield + s.spec.shield * 0.085 * dt)
    // An open fire eats the hull until somebody repairs it.
    if (s.hp / s.spec.hp < 0.3 && !s.parked && !s.docked && s.owner && !s.disabled)
      s.hp = Math.max(s.spec.hp * 0.06, s.hp - s.spec.hp * 0.0035 * dt)
    if (s.parked || s.docked || s.jump?.stage === 1) return
    if (s.owner) {
      this.guns(s)
      return
    }
    if (s.disabled || s.held) {
      const k = Math.exp(-dt * 0.9)
      s.f.thr = 0
      s.f.vx *= k
      s.f.vy *= k
      s.f.vz *= k
      s.f.x += s.f.vx * dt
      s.f.y += s.f.vy * dt
      s.f.z += s.f.vz * dt
      if (s.disabled) fly(s.f, { ...still, roll: 0.06, pitch: 0.02, drift: true }, s.spec, dt)
      return
    }
    if ((this.beat + s.seed) % 4 === 0) this.think(s)
    fly(s.f, s.stick, worn(s.spec, s.lost, 1 - s.hp / s.spec.hp), dt)
    const hit = bump(this.id, s.f, hulls[s.hull].radius * 0.5)
    if (hit > 0.5 && s.ai !== 'capital') this.hurt(s, Math.min(30, hit * 2))
    this.guns(s)
  }
  // Seats nobody sits in still fire, just not very well.
  private guns(s: Ship) {
    if (!s.turrets.length || s.disabled) return
    for (let i = 0; i < s.turrets.length; i++) {
      const t = s.turrets[i]
      if (t.by || (this.beat + i * 7 + s.seed) % (s.ai === 'capital' ? 26 : 22)) continue
      const foe = this.nearest(
        s,
        s.ai === 'capital' ? 1800 : 1100,
        (o) => this.hooks.hostile(s, o) && !o.disabled,
      )
      if (!foe) continue
      const r = this.hooks.random,
        at = lead([s.f.x, s.f.y, s.f.z], [foe.f.x, foe.f.y, foe.f.z], [foe.f.vx, foe.f.vy, foe.f.vz], 1500),
        dx = at[0] - s.f.x,
        dy = at[1] - s.f.y,
        dz = at[2] - s.f.z,
        l = Math.hypot(dx, dy, dz) || 1,
        e = s.owner ? 0.03 : 0.045
      const d: V3 = [dx / l + (r() - 0.5) * e, dy / l + (r() - 0.5) * e, dz / l + (r() - 0.5) * e],
        local = back(s.f.q, ...d)
      t.yaw = Math.atan2(-local[0], -local[2])
      t.pitch = Math.asin(clamp(local[1], -1, 1))
      this.turret(s, i, d, s.owner ? 0.6 : 0.8)
    }
  }
  private think(s: Ship) {
    for (const [k, t] of s.grudge) if (t < this.time) s.grudge.delete(k)
    const f = s.f
    s.boost = false
    if (s.ai === 'capital' || s.ai === 'liner') {
      s.stick = { ...still, thr: f.thr < 0.5 ? 1 : 0, yaw: Math.hypot(f.x, f.z) > 5200 ? 1 : 0.06 }
      return
    }
    let foe = s.foe ? this.ships.get(s.foe) : undefined
    if (foe && (foe.dying || foe.disabled || foe.parked || foe.docked || foe.jump?.stage === 1))
      foe = s.foe = undefined
    if (s.ai === 'trade' || s.ai === 'mark') {
      // Civilians run when shot at.
      const threat = this.nearest(s, 1500, (o) => s.grudge.has(o.id) || (o.side === 'pirate' && !!o.ai))
      if (threat) {
        const away = steer(f, f.x * 2 - threat.f.x, f.y * 2 - threat.f.y + 300, f.z * 2 - threat.f.z)
        s.stick = { ...away, thr: 1, boost: f.fuel > 1, roll: Math.sin(this.time * 1.3 + s.seed) * 0.6 }
        return
      }
      const g = (s.goal ??= this.lane()),
        t = steer(f, ...g, 0.7)
      s.stick = { ...t, thr: 1 }
      if (t.far < 500) {
        if (s.ai === 'mark') s.goal = this.around()
        else {
          // Arrived: jump away and let another one take its place.
          this.fx.push(['j', s.id, 0])
          this.ships.delete(s.id)
        }
      }
      return
    }
    foe ??= this.nearest(
      s,
      s.ai === 'raid' ? 6000 : 2600,
      (o) =>
        !o.disabled &&
        (this.hooks.hostile(s, o) || (s.side === 'pirate' && o.side === 'free' && o.ai === 'trade')),
    )
    s.foe = foe?.id
    if (!foe) {
      const g = (s.goal ??= this.around()),
        t = steer(f, ...g)
      s.stick = { ...t, thr: f.thr < 0.6 ? 1 : -0.2 }
      if (t.far < 400) s.goal = undefined
      return
    }
    // Attack runs: close in, shoot, break away before the collision, come around again.
    const h = hulls[foe.hull],
      to: V3 = [foe.f.x, foe.f.y, foe.f.z],
      aim = lead(
        [f.x, f.y, f.z],
        to,
        [foe.f.vx - f.vx, foe.f.vy - f.vy, foe.f.vz - f.vz],
        shipGuns[s.fit.gun].speed,
      ),
      t = steer(f, ...aim),
      near = h.radius + 130
    const breakOff = s.hitch > this.time
    if (!breakOff && t.far < near) s.hitch = this.time + 1.6 + this.hooks.random() * 1.6
    if (breakOff) {
      const r = s.seed % 2 ? 1 : -1,
        e = steer(f, f.x + f.vx * 3 + r * 500, f.y + ((s.seed % 5) - 2) * 190, f.z + f.vz * 3)
      s.stick = { ...e, thr: 1, boost: f.fuel > 2 && this.hooks.random() < 0.4, roll: r * 0.7 }
      return
    }
    const fast = Math.hypot(foe.f.vx, foe.f.vy, foe.f.vz) / s.spec.speed
    s.stick = {
      ...t,
      thr: f.thr < clamp(t.far / 800 + fast, 0.45, 1) ? 1 : -1,
      boost: t.far > 2200 && t.off < 0.3 && f.fuel > 1.5,
    }
    if (t.off < 0.1 && t.far < 1150 && Math.sin(this.time * 1.1 + s.seed) > -0.25) {
      const l = Math.hypot(aim[0] - f.x, aim[1] - f.y, aim[2] - f.z) || 1,
        e = 0.034,
        r = this.hooks.random
      this.shoot(
        s,
        [
          (aim[0] - f.x) / l + (r() - 0.5) * e,
          (aim[1] - f.y) / l + (r() - 0.5) * e,
          (aim[2] - f.z) / l + (r() - 0.5) * e,
        ],
        0.36,
      )
    }
    if (foe.owner && s.missiles > 0 && t.off < 0.2 && t.far < 1600 && this.hooks.random() < 0.004)
      this.launch(s, foe)
  }
  private shots(dt: number) {
    const keep: Bolt[] = []
    for (const b of this.bolts) {
      const sx = b.vx * dt,
        sy = b.vy * dt,
        sz = b.vz * dt,
        go = Math.hypot(sx, sy, sz)
      let hit: Ship | undefined
      for (const s of this.ships.values()) {
        if (s.id === b.by || s.parked || s.docked || s.jump?.stage === 1) continue
        const h = hulls[s.hull],
          reach = h.length * 0.5 + h.radius * 0.3 + go + 4
        if (Math.abs(s.f.x - b.x) > reach || Math.abs(s.f.y - b.y) > reach || Math.abs(s.f.z - b.z) > reach)
          continue
        const ox = s.f.x - b.x,
          oy = s.f.y - b.y,
          oz = s.f.z - b.z,
          t = clamp((ox * sx + oy * sy + oz * sz) / (go * go), 0, 1),
          slack = s.owner ? 0.4 : h.length < 40 ? 4.2 : 1
        // Long hulls need more samples than the closest point to the centre.
        const hits = [t, 0, 0.5, 1].some(
          (k) => hullGap(s.f, h.length, h.radius, b.x + sx * k, b.y + sy * k, b.z + sz * k) < slack,
        )
        if (hits) {
          hit = s
          break
        }
      }
      if (hit) {
        const from = this.ships.get(b.by)
        if (!from || from.side !== hit.side || from.owner !== hit.owner) {
          const allied = from && !this.hooks.hostile(from, hit) && !from.owner
          if (!allied)
            this.hurt(hit, b.damage * (b.ion > 1 && hit.shield <= 0 ? 0.8 : 1), b.ion, b.by, [b.x, b.y, b.z])
        }
        continue
      }
      b.x += sx
      b.y += sy
      b.z += sz
      b.left -= dt
      if (b.left > 0) keep.push(b)
    }
    this.bolts = keep
    this.missiles = this.missiles.filter((m) => {
      const t = this.ships.get(m.to)
      m.left -= dt
      if (!t || m.left <= 0 || t.jump?.stage === 1 || t.parked || t.docked) return false
      const dx = t.f.x - m.x,
        dy = t.f.y - m.y,
        dz = t.f.z - m.z,
        d = Math.hypot(dx, dy, dz) || 1,
        // A barrel roll at the right moment throws it off.
        k = 1 - Math.exp(-dt * (t.f.roll ? 0.3 : 2.6))
      m.d = [m.d[0] + (dx / d - m.d[0]) * k, m.d[1] + (dy / d - m.d[1]) * k, m.d[2] + (dz / d - m.d[2]) * k]
      const l = Math.hypot(...m.d) || 1
      m.speed = Math.min(780, m.speed + 300 * dt)
      m.x += (m.d[0] / l) * m.speed * dt
      m.y += (m.d[1] / l) * m.speed * dt
      m.z += (m.d[2] / l) * m.speed * dt
      if (hullGap(t.f, hulls[t.hull].length, hulls[t.hull].radius, m.x, m.y, m.z) < 8 + m.speed * dt) {
        this.hurt(t, m.damage * (this.ships.get(m.by)?.owner ? 1 : 0.5), 1, m.by, [m.x, m.y, m.z])
        this.fx.push(['x', m.x, m.y, m.z, 18])
        return false
      }
      return true
    })
  }
  // Keep the lanes alive without letting them fill up.
  private keep() {
    const all = [...this.ships.values()],
      traders = all.filter((s) => s.ai === 'trade').length
    if (traders < 6 && this.hooks.random() < 0.3) {
      const s = this.trader(this.edge())
      s.goal = this.hooks.random() < 0.5 && stationOf(this.id) ? stations[stationOf(this.id)!].at : orbitGate
      this.fx.push(['j', s.id, 1])
    }
    for (const s of all) {
      if (s.owner) continue
      const lonely = !this.players.some((p) => Math.hypot(p.f.x - s.f.x, p.f.z - s.f.z) < 3500)
      // Wrecks and released ships leave when nobody looks.
      if ((s.disabled || s.held) && lonely && this.time - s.bornAt > 120 && !s.tag) this.ships.delete(s.id)
      if (Math.hypot(s.f.x, s.f.y, s.f.z) > sectorRadius * 1.15) this.ships.delete(s.id)
    }
    this.wave -= 0.5
    if (this.wave <= 0) {
      this.wave = 110 + this.hooks.random() * 90
      const p = this.players.filter((s) => !s.parked && !s.docked)[0]
      if (p && all.filter((s) => s.ai === 'raid').length < 4) {
        const d = ahead(p.f.q),
          side: Side =
            this.hooks.random() < 0.55 || p.side === 'hunter'
              ? 'pirate'
              : p.side === 'republic'
                ? 'separatist'
                : 'republic'
        this.spawnRaid(side, 2 + Math.floor(this.hooks.random() * 2), [
          p.f.x + d[0] * 2600 + 500,
          p.f.y + 200,
          p.f.z + d[2] * 2600,
        ])
      }
    }
  }
  release(s: Ship) {
    s.held = false
    s.inspected = true
    s.goal = this.edge()
  }
}
