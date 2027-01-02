// Everything that happens on foot: a planet, a station or the inside of a ship. One class runs them all.
import { clamp, gap } from '../common/net'
import {
  beasts,
  guns,
  powers,
  saber,
  vehicles,
  type Deck,
  type Kind,
  type PlanetId,
  type Power,
  type Side,
  type Solid,
  type Tool,
  type Vehicle,
} from './data'
import type { Ground, Town } from './ground'
import { route, survey, slide } from './decks'
import type { ActName, Fx } from './wire'

export type Terrain = {
  floor: (x: number, z: number, feet: number) => number
  slide: (
    from: { x: number; y: number; z: number },
    to: { x: number; z: number },
    r: number,
    h: number,
  ) => { x: number; z: number }
  ray: (x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number) => number
  way?: (a: { x: number; z: number }, b: { x: number; z: number }) => { x: number; z: number }[]
  deep?: (x: number, y: number, z: number) => 'water' | 'lava' | undefined
}
const insideBox = (s: Solid, x: number, z: number) => {
  if (s.r) return Math.hypot(x - s.x, z - s.z) < s.r
  const c = Math.cos(s.yaw ?? 0),
    n = Math.sin(s.yaw ?? 0),
    dx = x - s.x,
    dz = z - s.z
  return Math.abs(dx * c - dz * n) < (s.w ?? 0) / 2 && Math.abs(dx * n + dz * c) < (s.d ?? 0) / 2
}
export function deckTerrain(d: Deck): Terrain {
  const open = (x: number, y: number, z: number) => {
    const tall = d.solids.some((s) => y > s.y0 && y < s.y1 && insideBox(s, x, z))
    if (tall) return false
    return d.zones.some((o) => {
      const dx = x - o.x,
        dz = z - o.z
      if (y > o.h) return false
      if (o.r) {
        const l = Math.hypot(dx, dz)
        return l < o.r && l > (o.r0 ?? 0)
      }
      const c = Math.cos(o.yaw ?? 0),
        n = Math.sin(o.yaw ?? 0)
      return Math.abs(dx * c - dz * n) < o.w! / 2 && Math.abs(dx * n + dz * c) < o.d! / 2
    })
  }
  return {
    floor: () => 0,
    slide: (from, to, r) => slide(d, from, to, r),
    ray(x, y, z, dx, dy, dz, max) {
      for (let t = 0.3; t < max; t += 0.35) {
        const Y = y + dy * t
        if (Y < 0 || !open(x + dx * t, Y, z + dz * t)) return t
      }
      return max
    },
    // Until the deck is surveyed people simply walk straight on.
    way: (a, b) => (survey(d, 0) ? route(d, a, b) : [b]),
  }
}
export const groundTerrain = (g: Ground): Terrain => ({
  floor: (x, z, feet) => g.floor(x, z, feet),
  slide: (from, to, r, h) => g.slide(from, to, r, h),
  ray: (x, y, z, dx, dy, dz, max) => g.ray(x, y, z, dx, dy, dz, max),
  deep: (x, y, z) =>
    g.water !== null && y < g.water - 1.1 && g.height(x, z) < g.water - 1.1
      ? g.lava
        ? 'lava'
        : 'water'
      : g.lava && g.water !== null && y < g.water + 0.1 && g.height(x, z) < g.water
        ? 'lava'
        : undefined,
})
export type Actor = {
  id: string
  kind: Kind
  side: Side
  name?: string
  seed: number
  tool: Tool | null
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  speed: number
  dir: number // movement direction relative to yaw
  r: number
  tall: number
  hp: number
  max: number
  act: ActName
  actAt: number
  actFor: number
  drawn: boolean
  aim: boolean
  crouch: boolean
  air: boolean
  jet: boolean
  down: number // seconds left to be helped, or until the body is gone
  dead: boolean
  downAt: number
  downBy?: string
  aid: number // 0..1, a friend helping this actor up
  aidAt: number
  aidBy?: string
  helps?: string // the friend this soldier runs to
  stun: number // time until which the actor cannot act
  held: 'none' | 'choke' | 'freeze' | 'whip' | 'cuffed'
  heldUntil: number
  lift: number
  kx: number // knock velocity
  ky: number
  kz: number
  captive?: string // player who leads this actor
  town?: string
  tag?: string
  player?: boolean
  car?: string
  seat?: string
  guard: number // shots absorbed
  boost: number // overcharge until
  marked: number
  grudge: Map<string, number> // actor or side ids this one shoots at, until a time
  talk?: string
  talkAt: number
  // Brain of a non-player
  post: { x: number; z: number; yaw: number }
  home: { x: number; z: number; r: number }
  goal?: { x: number; z: number }
  path: { x: number; z: number }[]
  foe?: string
  think: number
  shot: number
  mag: number
  strafe: number
  calm: boolean
  essential?: boolean
  seen: number
}
// A weapon that somebody put down.
export type Item = { id: string; tool: Tool; x: number; y: number; z: number; yaw: number; by: string }
export const downTime = 30
const soldier = (a: Actor) =>
  !a.player &&
  !a.essential &&
  ['trooper', 'cyborg', 'thug', 'hunter'].includes(a.kind) &&
  (!a.tag || a.tag === 'guard')
export type Car = {
  id: string
  kind: Vehicle
  seed: number
  x: number
  y: number
  z: number
  yaw: number
  speed: number
  turn: number
  hp: number
  riders: string[] // the first one drives
  at: number // time of the last driver packet
}
type Bolt = {
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  speed: number
  left: number
  damage: number
  by: string
  side: Side
  color: number
  blast?: number
  foe?: string
}
type Dome = { x: number; y: number; z: number; r: number; until: number; by: string; side: Side; hp: number }
type Nade = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  until: number
  by: string
  emp?: boolean
}
export const boltColor: Record<Side, number> = {
  republic: 0x4da3ff,
  separatist: 0xff3a2a,
  hunter: 0xffb43a,
  free: 0x7dffb0,
  pirate: 0xff6a2a,
}
const melee = (k: Kind) => k === 'seer' || k === 'dread'
const animal = (k: Kind) => !!beasts[k]
const stats: Partial<Record<Kind, { hp: number; speed: number; tool: Tool | null }>> = {
  trooper: { hp: 80, speed: 5.4, tool: 'rifle' },
  cyborg: { hp: 95, speed: 4.8, tool: 'rifle' },
  thug: { hp: 75, speed: 5.2, tool: 'pistols' },
  hunter: { hp: 190, speed: 6.2, tool: 'pistols' },
  seer: { hp: 420, speed: 7.4, tool: 'saber' },
  dread: { hp: 460, speed: 7.2, tool: 'saber' },
  bot: { hp: 70, speed: 4.2, tool: 'rifle' },
  sentry: { hp: 160, speed: 0, tool: 'repeater' },
  captain: { hp: 80, speed: 4.4, tool: 'pistols' },
  citizen: { hp: 45, speed: 4.6, tool: null },
  keeper: { hp: 999, speed: 2, tool: null },
}
export type Hooks = {
  random: () => number
  hurt: (who: Actor, n: number, from: Actor | undefined, at: { x: number; y: number; z: number }) => void // a player got hit
  fell: (who: Actor, by: Actor | undefined, field: Field) => void
  floored: (who: Actor, by: Actor | undefined, field: Field) => void
  hostile: (a: Actor, b: Actor) => boolean
  crime: (by: Actor, on: Actor) => void // a player hurt somebody
  shove: (who: Actor, x: number, y: number, z: number) => void
  hit: (by: Actor, kill: boolean) => void
  block: (who: Actor, yaw: number) => boolean // a player parries, costs energy
}
let serial = 0
export const freshId = (p: string) => p + (++serial).toString(36)
export class Field {
  actors = new Map<string, Actor>()
  cars = new Map<string, Car>()
  items = new Map<string, Item>()
  bolts: Bolt[] = []
  domes: Dome[] = []
  nades: Nade[] = []
  fx: Fx[] = []
  time = 0
  private beat = 0
  constructor(
    readonly place: string,
    readonly terrain: Terrain,
    readonly hooks: Hooks,
    readonly planet?: PlanetId,
  ) {}
  add(kind: Kind, side: Side, x: number, z: number, o: Partial<Actor> = {}): Actor {
    const b = beasts[kind],
      s = stats[kind],
      a: Actor = {
        id: o.id ?? freshId(kind[0]),
        kind,
        side,
        seed: Math.floor(this.hooks.random() * 1e6),
        tool: s?.tool ?? null,
        x,
        y: 0,
        z,
        yaw: 0,
        pitch: 0,
        speed: 0,
        dir: 0,
        r: b?.radius ?? 0.36,
        tall: b?.height ?? 1.8,
        hp: b?.hp ?? s?.hp ?? 100,
        max: b?.hp ?? s?.hp ?? 100,
        act: 'none',
        actAt: -9,
        actFor: 0,
        drawn: false,
        aim: false,
        crouch: false,
        air: false,
        jet: false,
        down: 0,
        dead: false,
        downAt: -9,
        aid: 0,
        aidAt: -9,
        stun: 0,
        held: 'none',
        heldUntil: 0,
        lift: 0,
        kx: 0,
        ky: 0,
        kz: 0,
        guard: 0,
        boost: 0,
        marked: 0,
        grudge: new Map(),
        talkAt: 0,
        post: { x, z, yaw: 0 },
        home: { x, z, r: 14 },
        path: [],
        think: this.hooks.random() * 0.5,
        shot: 0,
        mag: 20,
        strafe: 1,
        calm: false,
        seen: 0,
        ...o,
      }
    if (o.y === undefined) this.settle(a)
    else a.y = this.terrain.floor(x, z, o.y)
    if (kind === 'flier') a.y += 14 + this.hooks.random() * 16
    a.yaw = a.post.yaw
    this.actors.set(a.id, a)
    return a
  }
  // Stand somebody on open ground next to the wanted place, never inside a house or on its roof.
  private settle(a: Actor) {
    const { x, z } = a,
      f = this.terrain
    for (let i = 0; i < 60; i++) {
      const r = i * 0.35,
        nx = x + Math.cos(i * 2.4) * r,
        nz = z + Math.sin(i * 2.4) * r
      // The lowest dry level: the ground, or the platform of a town at sea.
      let y = f.floor(nx, nz, -400)
      for (let up = y; f.deep?.(nx, y, nz) && up < y + 60; up += 2) y = f.floor(nx, nz, up)
      if (f.deep?.(nx, y, nz)) continue
      const free = f.slide({ x: nx, y, z: nz }, { x: nx, z: nz }, 0.4, 1.8)
      if (Math.hypot(free.x - nx, free.z - nz) > 0.05) continue
      a.x = nx
      a.z = nz
      a.y = y
      return
    }
    a.y = f.floor(x, z, 400)
  }
  near(x: number, z: number, r: number, test?: (a: Actor) => boolean) {
    const out: Actor[] = []
    for (const a of this.actors.values())
      if (
        Math.abs(a.x - x) < r &&
        Math.abs(a.z - z) < r &&
        Math.hypot(a.x - x, a.z - z) < r &&
        (!test || test(a))
      )
        out.push(a)
    return out
  }
  busy(a: Actor) {
    return a.dead || a.down > 0 || a.stun > this.time || a.held !== 'none'
  }
  play(a: Actor, act: ActName, secs: number) {
    a.act = act
    a.actAt = this.time
    a.actFor = secs
  }
  say(a: Actor, text: string, every = 6) {
    if (this.time - a.talkAt < every) return
    a.talkAt = this.time
    a.talk = text
    this.fx.push(['s', a.id, text])
  }
  sight(
    a: { x: number; y: number; z: number },
    b: { x: number; y: number; z: number; tall: number },
    eye = 1.5,
  ) {
    const dx = b.x - a.x,
      dy = b.y + b.tall * 0.6 - a.y - eye,
      dz = b.z - a.z,
      d = Math.hypot(dx, dy, dz)
    return d < 1 || this.terrain.ray(a.x, a.y + eye, a.z, dx / d, dy / d, dz / d, d) >= d - 0.6
  }
  shoot(
    a: Actor,
    dx: number,
    dy: number,
    dz: number,
    tool: Exclude<Tool, 'saber'>,
    scale = 1,
    from?: { x: number; y: number; z: number },
    color = boltColor[a.side],
  ) {
    const g = guns[tool],
      r = this.hooks.random,
      o = from ?? { x: a.x - Math.sin(a.yaw) * 0.5, y: a.y + a.tall * 0.76, z: a.z - Math.cos(a.yaw) * 0.5 }
    for (let i = 0; i < g.pellets; i++) {
      const s = g.spread * (a.aim ? 0.35 : 1)
      let x = dx + (r() - 0.5) * 2 * s,
        y = dy + (r() - 0.5) * 2 * s,
        z = dz + (r() - 0.5) * 2 * s
      const l = Math.hypot(x, y, z) || 1
      x /= l
      y /= l
      z /= l
      const left = this.terrain.ray(o.x, o.y, o.z, x, y, z, g.range)
      this.bolts.push({
        ...o,
        dx: x,
        dy: y,
        dz: z,
        speed: g.speed,
        left,
        damage: g.damage * scale * (a.boost > this.time ? 1.5 : 1),
        by: a.id,
        side: a.side,
        color,
      })
      this.fx.push(['b', o.x, o.y, o.z, x, y, z, g.speed, left, color, a.id])
    }
  }
  rocket(a: Actor, dx: number, dy: number, dz: number, foe?: Actor) {
    const o = { x: a.x + dx * 0.6, y: a.y + 1.4, z: a.z + dz * 0.6 }
    this.bolts.push({
      ...o,
      dx,
      dy,
      dz,
      speed: 34,
      left: 90,
      damage: 85,
      by: a.id,
      side: a.side,
      color: 0xffa040,
      blast: 4.5,
      foe: foe?.id,
    })
    this.fx.push(['r', o.x, o.y, o.z, foe?.id ?? ''])
  }
  throwNade(a: Actor, dx: number, dy: number, dz: number) {
    const v = { vx: dx * 17, vy: dy * 17 + 4.5, vz: dz * 17 }
    this.nades.push({ x: a.x, y: a.y + 1.5, z: a.z, ...v, until: this.time + 1.9, by: a.id })
    this.fx.push(['g', a.x, a.y + 1.5, a.z, v.vx, v.vy, v.vz])
  }
  // Players who are on the same side cannot hurt each other or what they drive.
  private friends(by: Actor | undefined, a?: Actor) {
    return !!by?.player && !!a?.player && a !== by && !this.hooks.hostile(by, a)
  }
  private ours(by: Actor | undefined, c: Car) {
    return c.riders.some((id) => this.friends(by, this.actors.get(id)))
  }
  blast(x: number, y: number, z: number, r: number, damage: number, by?: Actor) {
    this.fx.push(['x', x, y, z, r])
    for (const a of this.near(x, z, r + 1)) {
      const d = Math.hypot(a.x - x, a.y + 0.9 - y, a.z - z)
      if (d > r + a.r || a.dead || this.friends(by, a)) continue
      const k = 1 - d / (r + a.r) / 1.4
      this.harm(a, damage * k, by, { x, y, z })
      this.knock(a, (a.x - x) / (d || 1), 0.55, (a.z - z) / (d || 1), 9 * k)
    }
    for (const c of this.cars.values())
      if (Math.hypot(c.x - x, c.y - y, c.z - z) < r + 1.5 && !this.ours(by, c)) this.wreck(c, damage * 0.9)
  }
  wreck(c: Car, n: number) {
    c.hp -= n
    if (c.hp > 0) return
    this.cars.delete(c.id)
    for (const id of c.riders) {
      const a = this.actors.get(id)
      if (a) a.car = undefined
    }
    c.riders = []
    this.blast(c.x, c.y + 0.8, c.z, 6, 55)
  }
  knock(a: Actor, x: number, y: number, z: number, power: number) {
    if (a.kind === 'worm' || a.kind === 'sentry') return
    if (a.player) this.hooks.shove(a, x * power, y * power, z * power)
    else {
      a.kx += x * power
      a.ky += y * power
      a.kz += z * power
    }
  }
  harm(a: Actor, n: number, by?: Actor, at: { x: number; y: number; z: number } = a) {
    if (a.dead || a.essential || n <= 0) return
    if (a.down > 0) {
      // Whoever is down can be finished off, after a moment to notice what happened.
      if (this.time - a.downAt < 0.6) return
      a.hp -= n
      if (by?.player && by !== a) this.hooks.hit(by, a.hp <= 0)
      if (a.hp <= 0) this.die(a, by)
      return
    }
    if (by && by !== a) {
      if (by.player) this.hooks.crime(by, a)
      if (!a.player && a.side !== by.side) {
        a.grudge.set(by.id, this.time + 45)
        for (const f of this.near(
          a.x,
          a.z,
          32,
          (o) => o.side === a.side && !o.player && o.kind !== 'citizen',
        ))
          f.grudge.set(by.id, this.time + 30)
      }
    }
    a.calm = false
    if (a.player) this.hooks.hurt(a, n, by, at)
    else a.hp -= n
    if (a.hp > 0) {
      if (by?.player && by !== a) this.hooks.hit(by, false)
      return
    }
    a.held = 'none'
    a.captive = undefined
    a.speed = 0
    a.helps = undefined
    if (by?.player && by !== a) this.hooks.hit(by, true)
    // Soldiers often survive a hit that is not too heavy. Mission targets and animals do not.
    const clings = a.player || (soldier(a) && n < 70 && this.hooks.random() < 0.45)
    if (!clings) return this.die(a, by)
    a.down = a.player ? downTime : 16
    a.hp = Math.min(a.max, a.player ? 60 : 26)
    a.downAt = this.time
    a.downBy = by?.id
    a.aid = 0
    a.foe = undefined
    this.hooks.floored(a, by, this)
  }
  die(a: Actor, by = a.downBy ? this.actors.get(a.downBy) : undefined) {
    a.dead = true
    a.hp = 0
    a.aid = 0
    a.speed = 0
    a.down = a.player ? 0 : 7
    this.hooks.fell(a, by, this)
  }
  lift(a: Actor, hp: number) {
    a.down = 0
    a.aid = 0
    a.aidBy = undefined
    a.downBy = undefined
    a.hp = Math.max(1, a.max * hp)
  }
  // Somebody kneels beside a friend who is down. Returns true once the friend stands.
  help(a: Actor, by: string, k: number) {
    a.aid = k
    a.aidAt = this.time
    a.aidBy = by
    if (k < 1) return false
    this.lift(a, 0.5)
    return true
  }
  private bleed(a: Actor, dt: number) {
    if (this.time - a.aidAt < 0.25) return
    a.aid = 0
    a.aidBy = undefined
    a.down -= dt
    if (a.down <= 0) this.die(a)
  }
  // Soldiers go and help mates who are down.
  private medic(a: Actor, dt: number, base: number) {
    if (!soldier(a) || !base) return false
    let o = a.helps ? this.actors.get(a.helps) : undefined
    if (o && (o.dead || o.down <= 0 || (o.aidBy && o.aidBy !== a.id && this.time - o.aidAt < 0.25)))
      o = undefined
    if (!o) {
      a.helps = undefined
      if (a.think < dt * 2)
        o = this.near(
          a.x,
          a.z,
          18,
          (b) =>
            b !== a &&
            b.down > 0 &&
            !b.dead &&
            b.side === a.side &&
            Math.abs(b.y - a.y) < 4 &&
            !this.hooks.hostile(a, b) &&
            !(b.aidBy && this.time - b.aidAt < 0.25),
        )[0]
      if (!o) return false
      a.helps = o.id
    }
    const d = Math.hypot(o.x - a.x, o.z - a.z)
    if (d > 1.5) {
      this.walk(a, o, base * 1.2, dt)
      return true
    }
    a.speed = 0
    a.yaw += gap(Math.atan2(-(o.x - a.x), -(o.z - a.z)), a.yaw) * Math.min(1, dt * 9)
    if (a.act !== 'interact') this.play(a, 'interact', 3.4)
    if (this.help(o, a.id, Math.min(1, o.aid + dt / 3.2))) {
      a.helps = undefined
      a.act = 'none'
    }
    return true
  }
  // ---- Abilities shared by players and bosses ----
  swing(a: Actor, n: number) {
    const reach = saber.reach
    let any = false
    for (const b of this.near(a.x, a.z, reach + 3.2)) {
      if (
        b === a ||
        b.dead ||
        (!a.player && !this.hooks.hostile(a, b)) ||
        (a.player && b.player && !this.hooks.hostile(a, b))
      )
        continue
      const d = Math.hypot(b.x - a.x, b.z - a.z) - b.r
      if (d > reach || Math.abs(b.y - a.y) > 2.6 + b.tall * 0.5) continue
      if (d > 0.5 && Math.abs(gap(Math.atan2(-(b.x - a.x), -(b.z - a.z)), a.yaw)) > saber.arc) continue
      if (a.player && b.captive === a.id) continue
      // Two blades meet.
      if (
        b.tool === 'saber' &&
        !this.busy(b) &&
        (b.player
          ? this.hooks.block(b, Math.atan2(-(a.x - b.x), -(a.z - b.z)))
          : b.act === 'block' || this.hooks.random() < 0.45)
      ) {
        this.fx.push(['d', (a.x + b.x) / 2, a.y + 1.3, (a.z + b.z) / 2])
        if (!b.player) this.play(b, 'block', 0.5)
        continue
      }
      any = true
      const k = 1 / (d + 0.5)
      this.harm(b, saber.damage * (n === 3 ? 1.6 : 1) * (a.player ? 1 : 0.42), a)
      this.knock(b, (b.x - a.x) * k * 0.5, 0.1, (b.z - a.z) * k * 0.5, n === 3 ? 6 : 2.4)
      this.fx.push([
        'h',
        b.x,
        b.y + b.tall * 0.6,
        b.z,
        b.kind === 'bot' || b.kind === 'sentry' || b.kind === 'cyborg' ? 2 : 1,
      ])
    }
    for (const c of this.cars.values())
      if (!c.riders.includes(a.id) && Math.hypot(c.x - a.x, c.z - a.z) < reach + 1) this.wreck(c, 30)
    return any
  }
  // The actor the eyes rest on: smallest angle inside a cone.
  aimed(a: Actor, range: number, cone = 0.22, test?: (b: Actor) => boolean) {
    const cp = Math.cos(a.pitch),
      dx = -Math.sin(a.yaw) * cp,
      dy = Math.sin(a.pitch),
      dz = -Math.cos(a.yaw) * cp
    let best: Actor | undefined,
      low = cone
    for (const b of this.near(a.x, a.z, range)) {
      if (b === a || b.dead || (test && !test(b))) continue
      const x = b.x - a.x,
        y = b.y + b.tall * 0.55 - a.y - 1.5,
        z = b.z - a.z,
        d = Math.hypot(x, y, z) || 1,
        off = Math.acos(clamp((x * dx + y * dy + z * dz) / d, -1, 1)) - Math.atan(b.r / d)
      if (off < low && this.sight(a, b)) {
        low = off
        best = b
      }
    }
    return best
  }
  cast(a: Actor, p: Power): boolean {
    const spec = powers[p],
      sees = (b: Actor) =>
        b !== a &&
        (a.player && b.player ? this.hooks.hostile(a, b) : true) &&
        b.captive !== a.id &&
        !b.essential,
      tell = (x: number, y: number, z: number) => this.fx.push(['p', a.id, p, x, y, z]),
      fx = -Math.sin(a.yaw),
      fz = -Math.cos(a.yaw)
    switch (p) {
      case 'push': {
        this.play(a, 'push', 0.6)
        tell(a.x + fx * 6, a.y + 1.2, a.z + fz * 6)
        for (const b of this.near(a.x, a.z, spec.range, sees)) {
          const d = Math.hypot(b.x - a.x, b.z - a.z) || 1
          if (d > 2 && ((b.x - a.x) * fx + (b.z - a.z) * fz) / d < 0.55) continue
          const k = 1 - d / spec.range / 1.5
          this.harm(b, 12 * k + 6, a)
          this.knock(b, (b.x - a.x) / d, 0.45, (b.z - a.z) / d, 19 * k)
          if (!b.player) b.stun = Math.max(b.stun, this.time + 1.3)
        }
        for (const b of this.bolts)
          if (
            b.by !== a.id &&
            Math.hypot(b.x - a.x, b.z - a.z) < 9 &&
            (b.x - a.x) * fx + (b.z - a.z) * fz > 0
          ) {
            b.dx = fx
            b.dy = 0.05
            b.dz = fz
            b.by = a.id
            b.side = a.side
            b.left = 40
            this.fx.push(['b', b.x, b.y, b.z, fx, 0.05, fz, b.speed, 40, b.color, a.id])
          }
        return true
      }
      case 'freeze': {
        const b = this.aimed(a, spec.range, 0.3, sees)
        this.play(a, 'freeze', 0.8)
        if (!b) {
          tell(a.x + fx * 8, a.y + 1.4, a.z + fz * 8)
          return true
        }
        tell(b.x, b.y + 1, b.z)
        b.held = 'freeze'
        b.heldUntil = this.time + (b.player ? 2 : 4)
        this.harm(b, 1, a)
        return true
      }
      case 'choke': {
        const b = this.aimed(a, spec.range, 0.3, (o) => sees(o) && o.kind !== 'worm' && o.kind !== 'sentry')
        if (!b) return false
        this.play(a, 'choke', 0.4)
        b.held = 'choke'
        b.heldUntil = this.time + 0.35
        b.lift = Math.min(1.5, b.lift + 0.12)
        this.harm(b, b.player ? 2.2 : 4.5, a)
        tell(b.x, b.y + 1.6, b.z)
        return true
      }
      case 'lightning': {
        this.play(a, 'lightning', 0.35)
        let first: Actor | undefined
        for (const b of this.near(a.x, a.z, spec.range, sees)) {
          const d = Math.hypot(b.x - a.x, b.z - a.z) || 1
          if (((b.x - a.x) * fx + (b.z - a.z) * fz) / d < 0.86 || !this.sight(a, b)) continue
          if (b.player && b.tool === 'saber' && this.hooks.block(b, Math.atan2(-(a.x - b.x), -(a.z - b.z))))
            continue
          this.harm(b, a.player ? 9 : 4, a)
          b.stun = Math.max(b.stun, this.time + 0.3)
          tell(b.x, b.y + 1.1, b.z)
          first ??= b
        }
        if (!first) tell(a.x + fx * 9, a.y + 1.2 + Math.sin(a.pitch) * 9, a.z + fz * 9)
        return true
      }
      case 'stim':
        this.play(a, 'stim', 0.9)
        tell(a.x, a.y + 1, a.z)
        for (const b of this.near(
          a.x,
          a.z,
          spec.range,
          (o) => !o.dead && o.down <= 0 && !this.hooks.hostile(a, o) && !animal(o.kind),
        ))
          b.hp = Math.min(b.max, b.hp + 55)
        return true
      case 'nanites':
        this.play(a, 'stim', 0.9)
        tell(a.x, a.y + 1, a.z)
        a.hp = Math.min(a.max, a.hp + 75)
        return true
      case 'shield':
        this.play(a, 'throw', 0.6)
        this.domes.push({
          x: a.x + fx * 1.5,
          y: a.y,
          z: a.z + fz * 1.5,
          r: spec.range,
          until: this.time + 9,
          by: a.id,
          side: a.side,
          hp: 420,
        })
        tell(a.x + fx * 1.5, a.y, a.z + fz * 1.5)
        return true
      case 'grenade':
        this.play(a, 'throw', 0.6)
        this.throwNade(a, fx * Math.cos(a.pitch), Math.sin(a.pitch), fz * Math.cos(a.pitch))
        return true
      case 'scan':
        this.play(a, 'interact', 0.6)
        tell(a.x, a.y + 1, a.z)
        for (const b of this.near(a.x, a.z, spec.range, sees)) b.marked = this.time + 9
        return true
      case 'overcharge':
        this.play(a, 'stim', 0.6)
        a.boost = this.time + 6
        tell(a.x, a.y + 1, a.z)
        return true
      case 'sentry':
      case 'decoy': {
        this.play(a, 'throw', 0.6)
        const at = this.terrain.slide(a, { x: a.x + fx * 1.8, z: a.z + fz * 1.8 }, 0.4, 1.6)
        for (const o of [...this.actors.values()]) if (o.tag === p + a.id) this.actors.delete(o.id)
        const b = this.add(p === 'sentry' ? 'bot' : 'hunter', a.side, at.x, at.z, {
          y: a.y + 1,
          tag: p + a.id,
          seed: p === 'decoy' ? a.seed : 7,
          tool: p === 'decoy' ? null : 'repeater',
          hp: p === 'decoy' ? 120 : 150,
          max: 150,
          name: p === 'decoy' ? a.name : 'Guard bot',
        })
        b.yaw = b.post.yaw = a.yaw
        b.home = { x: at.x, z: at.z, r: 6 }
        b.heldUntil = this.time + (p === 'decoy' ? 12 : 60)
        tell(at.x, a.y, at.z)
        return true
      }
      case 'emp':
        this.play(a, 'push', 0.6)
        tell(a.x, a.y + 1, a.z)
        for (const b of this.near(a.x, a.z, spec.range, (o) => sees(o) && this.hooks.hostile(a, o))) {
          const metal = ['bot', 'sentry', 'cyborg'].includes(b.kind)
          this.harm(b, metal ? 40 : 10, a)
          b.stun = Math.max(b.stun, this.time + (metal ? 5 : b.player ? 0.8 : 2))
        }
        return true
      case 'rocket':
        this.play(a, 'rocket', 0.7)
        this.rocket(
          a,
          fx * Math.cos(a.pitch),
          Math.sin(a.pitch),
          fz * Math.cos(a.pitch),
          this.aimed(a, spec.range, 0.35, (b) => sees(b) && (this.hooks.hostile(a, b) || b.grudge.has(a.id))),
        )
        return true
      case 'flame':
        this.play(a, 'flame', 0.35)
        tell(a.x + fx * 7, a.y + 1.2 + Math.sin(a.pitch) * 7, a.z + fz * 7)
        for (const b of this.near(a.x, a.z, spec.range, sees)) {
          const d = Math.hypot(b.x - a.x, b.z - a.z) || 1
          if (d > 1.2 && ((b.x - a.x) * fx + (b.z - a.z) * fz) / d < 0.8) continue
          this.harm(b, 11, a)
        }
        return true
      case 'whip': {
        const b = this.aimed(a, spec.range, 0.3, (o) => sees(o) && o.kind !== 'worm' && o.kind !== 'sentry')
        this.play(a, 'whip', 0.8)
        if (!b) {
          tell(a.x + fx * 12, a.y + 1.3, a.z + fz * 12)
          return true
        }
        tell(b.x, b.y + 1, b.z)
        b.held = 'whip'
        b.heldUntil = this.time + (b.player ? 2.5 : 8)
        const d = Math.hypot(b.x - a.x, b.z - a.z) || 1
        this.knock(b, (a.x - b.x) / d, 0.25, (a.z - b.z) / d, Math.min(20, d * 1.5))
        this.harm(b, 4, a)
        return true
      }
    }
  }
  // ---- Simulation ----
  tick(dt: number) {
    this.time += dt
    this.beat++
    this.fly(dt)
    for (const d of this.domes) if (d.hp <= 0) d.until = 0
    this.domes = this.domes.filter((d) => d.until > this.time)
    let i = 0
    for (const a of [...this.actors.values()]) {
      if (a.act !== 'none' && this.time - a.actAt > a.actFor) a.act = 'none'
      if (a.held !== 'none' && a.held !== 'cuffed' && a.heldUntil < this.time) a.held = 'none'
      if (a.held !== 'choke') a.lift = Math.max(0, a.lift - dt * 5)
      if (a.player) {
        if (a.down > 0) this.bleed(a, dt)
        continue
      }
      if (a.dead) {
        a.down -= dt
        this.drift(a, dt)
        if (a.down <= 0) this.actors.delete(a.id)
        continue
      }
      if (a.down > 0) {
        this.drift(a, dt)
        this.bleed(a, dt)
        continue
      }
      if (a.tag?.startsWith('decoy') && a.heldUntil < this.time) {
        this.actors.delete(a.id)
        continue
      }
      // Minds and legs run at 20 Hz, spread over three ticks.
      if ((i++ + this.beat) % 3) continue
      this.mind(a, dt * 3)
    }
  }
  private fly(dt: number) {
    for (const n of this.nades) {
      n.vy -= 18 * dt
      const d = Math.hypot(n.vx, n.vy, n.vz) || 1,
        go = d * dt
      if (this.terrain.ray(n.x, n.y, n.z, n.vx / d, n.vy / d, n.vz / d, go + 0.2) < go + 0.15) {
        n.vx *= 0.45
        n.vz *= 0.45
        n.vy = Math.abs(n.vy) * 0.4
      } else {
        n.x += n.vx * dt
        n.y += n.vy * dt
        n.z += n.vz * dt
      }
      if (n.until < this.time) this.blast(n.x, n.y + 0.2, n.z, 6, 95, this.actors.get(n.by))
    }
    this.nades = this.nades.filter((n) => n.until >= this.time)
    const keep: Bolt[] = []
    for (const b of this.bolts) {
      if (b.foe) {
        const t = this.actors.get(b.foe)
        if (t && !t.dead) {
          const x = t.x - b.x,
            y = t.y + 1 - b.y,
            z = t.z - b.z,
            l = Math.hypot(x, y, z) || 1,
            k = Math.min(1, dt * 5)
          b.dx += (x / l - b.dx) * k
          b.dy += (y / l - b.dy) * k
          b.dz += (z / l - b.dz) * k
          const n = Math.hypot(b.dx, b.dy, b.dz) || 1
          b.dx /= n
          b.dy /= n
          b.dz /= n
        }
        if (this.terrain.ray(b.x, b.y, b.z, b.dx, b.dy, b.dz, b.speed * dt + 0.3) < b.speed * dt + 0.2)
          b.left = 0
      }
      const go = Math.min(b.speed * dt, b.left)
      if (this.strike(b, go)) continue
      b.x += b.dx * go
      b.y += b.dy * go
      b.z += b.dz * go
      b.left -= b.speed * dt
      if (b.left <= 0) {
        if (b.blast) this.blast(b.x, b.y, b.z, b.blast, b.damage, this.actors.get(b.by))
        continue
      }
      keep.push(b)
    }
    this.bolts = keep.length > 400 ? keep.slice(-400) : keep
  }
  private strike(b: Bolt, go: number) {
    for (const d of this.domes) {
      if (d.side === b.side || Math.hypot(b.x - d.x, b.y - d.y, b.z - d.z) < d.r - 1) continue
      const x = b.x + b.dx * go,
        y = b.y + b.dy * go,
        z = b.z + b.dz * go
      if (Math.hypot(x - d.x, y - d.y, z - d.z) > d.r) continue
      d.hp -= b.damage
      this.fx.push(['h', x, y, z, 3])
      return true
    }
    const shooter = this.actors.get(b.by)
    let best: Actor | undefined,
      when = go
    for (const a of this.actors.values()) {
      if (a.id === b.by || a.dead) continue
      // Soldiers leave players who are down alone. Another player may not.
      if (a.down > 0 && a.player && !shooter?.player) continue
      const ox = a.x - b.x,
        oz = a.z - b.z
      if (Math.abs(ox) > go + 4 || Math.abs(oz) > go + 4) continue
      const reach = a.r + (a.player ? 0.06 : 0.2),
        t = clamp(ox * b.dx + oz * b.dz, 0, go) / Math.max(0.05, b.dx * b.dx + b.dz * b.dz) ** 0.5,
        s = clamp(t, 0, go),
        dx = ox - b.dx * s,
        dz = oz - b.dz * s,
        y = b.y + b.dy * s - a.y - a.lift
      if (
        dx * dx + dz * dz > reach * reach ||
        y < -0.1 ||
        y > (a.down > 0 ? 0.8 : a.crouch ? 1.25 : a.tall + 0.1)
      )
        continue
      if (
        shooter &&
        !this.hooks.hostile(shooter, a) &&
        (!shooter.player || a.player || a.captive === shooter.id)
      )
        continue
      if (s <= when) {
        when = s
        best = a
      }
    }
    if (!best) {
      for (const c of this.cars.values()) {
        if (
          c.riders.includes(b.by) ||
          this.ours(shooter, c) ||
          Math.hypot(c.x - b.x - b.dx * go, c.z - b.z - b.dz * go) > vehicles[c.kind].radius ||
          Math.abs(c.y + 1 - b.y) > 1.5
        )
          continue
        this.fx.push(['h', b.x, b.y, b.z, 2])
        this.wreck(c, b.damage)
        return true
      }
      return false
    }
    const x = b.x + b.dx * when,
      y = b.y + b.dy * when,
      z = b.z + b.dz * when
    if (!b.blast && best.tool === 'saber' && !this.busy(best)) {
      const from = Math.atan2(b.dx, b.dz),
        ok = best.player
          ? this.hooks.block(best, from)
          : Math.abs(gap(from, best.yaw)) < 1.3 && this.hooks.random() < 0.72
      if (ok) {
        // A parried shot goes back to where it came from, more or less.
        const t = shooter ?? best,
          r = this.hooks.random,
          X = t.x - x + (r() - 0.5) * 2.4,
          Y = t.y + 1 - y + (r() - 0.5) * 1.4,
          Z = t.z - z + (r() - 0.5) * 2.4,
          l = Math.hypot(X, Y, Z) || 1,
          left = this.terrain.ray(x, y, z, X / l, Y / l, Z / l, 60)
        this.fx.push(['d', x, y, z])
        this.fx.push(['b', x, y, z, X / l, Y / l, Z / l, b.speed, left, b.color, best.id])
        this.bolts.push({
          ...b,
          x,
          y,
          z,
          dx: X / l,
          dy: Y / l,
          dz: Z / l,
          left,
          by: best.id,
          side: best.side,
        })
        if (!best.player) this.play(best, 'block', 0.35)
        return true
      }
    }
    if (b.blast) this.blast(x, y, z, b.blast, b.damage, shooter)
    else {
      const head = y - best.y > best.tall * 0.86 && !animal(best.kind)
      this.fx.push(['h', x, y, z, ['bot', 'sentry', 'cyborg'].includes(best.kind) ? 2 : 1])
      // Guards are poor shots on purpose. Players should lose to numbers, not to luck.
      this.harm(
        best,
        b.damage * (head ? 1.7 : 1) * (shooter && !shooter.player ? (best.player ? 0.42 : 0.7) : 1),
        shooter,
        { x: x - b.dx * 20, y, z: z - b.dz * 20 },
      )
    }
    return true
  }
  private drift(a: Actor, dt: number) {
    if (a.kind === 'flier' && !a.dead) return
    const floor = this.terrain.floor(a.x, a.z, a.y)
    if (Math.abs(a.kx) + Math.abs(a.kz) > 0.2) {
      const to = this.terrain.slide(a, { x: a.x + a.kx * dt, z: a.z + a.kz * dt }, a.r, a.tall)
      a.x = to.x
      a.z = to.z
      const k = Math.exp(-dt * (a.y > floor + 0.1 ? 0.6 : 5))
      a.kx *= k
      a.kz *= k
    }
    a.ky -= 20 * dt
    a.y += a.ky * dt
    a.air = a.y > floor + 0.25
    if (a.y <= floor || (a.ky <= 0 && a.y - floor < 0.5)) {
      a.y = floor
      a.ky = 0
    }
  }
  private mind(a: Actor, dt: number) {
    this.drift(a, dt)
    if (this.terrain.deep?.(a.x, a.y, a.z) === 'lava') return this.harm(a, 60)
    if (a.held !== 'none' && a.held !== 'cuffed') {
      a.speed = 0
      return
    }
    if (a.stun > this.time) {
      a.speed = 0
      return
    }
    if (a.captive) return this.follow(a, dt)
    if (animal(a.kind)) return this.beast(a, dt)
    if ((a.think -= dt) <= 0) {
      a.think = 0.28 + this.hooks.random() * 0.2
      this.look(a)
    }
    const foe = a.foe ? this.actors.get(a.foe) : undefined,
      base = stats[a.kind]?.speed ?? 4.5
    if (this.medic(a, dt, base)) return
    if (!foe || foe.dead || foe.down > 0) {
      a.foe = undefined
      a.aim = false
      if (this.time - a.seen > 9) a.drawn = ['trooper', 'cyborg', 'bot', 'sentry'].includes(a.kind) && !a.calm
      this.stroll(a, dt, base)
      return
    }
    const dx = foe.x - a.x,
      dz = foe.z - a.z,
      d = Math.hypot(dx, dz) || 1,
      yaw = Math.atan2(-dx, -dz)
    if (a.kind === 'citizen' || a.kind === 'keeper' || !a.tool) {
      // Run away from trouble, then cower.
      if (d < 26) this.walk(a, { x: a.x - (dx / d) * 8, z: a.z - (dz / d) * 8 }, base * 1.35, dt)
      else {
        a.speed = 0
        a.crouch = true
      }
      return
    }
    a.drawn = true
    a.seen = this.time
    a.yaw += gap(yaw, a.yaw) * Math.min(1, dt * 9)
    a.pitch = clamp(Math.atan2(foe.y + foe.tall * 0.55 - a.y - 1.4, d), -1, 1)
    if (melee(a.kind)) {
      if (d > saber.reach * 0.75 + foe.r) this.walk(a, foe, base * (d > 9 ? 1.25 : 0.9), dt, yaw)
      else {
        a.speed = 0
        if (this.time > a.shot) {
          const n = 1 + Math.floor(this.hooks.random() * 3)
          a.shot = this.time + 0.75 + this.hooks.random() * 0.5
          this.play(a, ('swing' + n) as ActName, 0.5)
          this.swing(a, n)
        }
      }
      if (this.time > a.strafe && d < 15) {
        a.strafe = this.time + 4 + this.hooks.random() * 4
        this.cast(
          a,
          a.kind === 'seer'
            ? this.hooks.random() < 0.6
              ? 'push'
              : 'freeze'
            : this.hooks.random() < 0.5
              ? 'lightning'
              : 'choke',
        )
      }
      return
    }
    const g = guns[a.tool as Exclude<Tool, 'saber'>],
      keep = a.tool === 'scatter' ? 9 : a.tool === 'sniper' ? 40 : 17,
      see = this.sight(a, foe)
    a.aim = see
    if (base) {
      if (!see || d > keep * 1.5) this.walk(a, foe, base * 1.1, dt, yaw)
      else if (d < keep * 0.45) this.walk(a, { x: a.x - dx, z: a.z - dz }, base * 0.7, dt, yaw)
      else {
        const s = Math.sin(this.time * 0.6 + a.seed) > 0 ? 1 : -1
        this.walk(a, { x: a.x - (dz / d) * s * 4, z: a.z + (dx / d) * s * 4 }, base * 0.5, dt, yaw)
      }
    }
    if (!see || d > g.range || this.time < a.shot) return
    a.shot = this.time + 1 / g.rate + (a.mag-- > 0 ? 0.12 : 1.4)
    if (a.mag < 0) a.mag = 3 + Math.floor(this.hooks.random() * 5)
    const miss = 0.05 + Math.min(0.06, foe.speed * 0.006),
      r = this.hooks.random,
      ty = foe.y + foe.tall * 0.55 + foe.lift - a.y - a.tall * 0.76,
      l = Math.hypot(dx, ty, dz)
    this.shoot(
      a,
      dx / l + (r() - 0.5) * 2 * miss,
      ty / l + (r() - 0.5) * miss,
      dz / l + (r() - 0.5) * 2 * miss,
      a.tool as Exclude<Tool, 'saber'>,
    )
  }
  private look(a: Actor) {
    for (const [k, t] of a.grudge) if (t < this.time) a.grudge.delete(k)
    let best: Actor | undefined,
      low = a.calm ? 6 : a.kind === 'sentry' || a.tool === 'sniper' ? 62 : 44
    for (const b of this.actors.values()) {
      if (b === a || b.dead || b.down > 0 || b.essential || b.captive) continue
      let d = Math.hypot(b.x - a.x, b.z - a.z)
      if (d > 60) continue
      const mad = a.grudge.has(b.id)
      if (!mad && !this.hooks.hostile(a, b)) continue
      if (animal(b.kind) && d > 14) continue
      if (b.tag?.startsWith('decoy')) d *= 0.4
      if (b.crouch && !mad) d *= 1.7 // sneaking works until somebody gets shot
      if (d < (mad ? 60 : low) && (d < 5 || this.sight(a, b))) {
        low = d
        best = b
      }
    }
    if (best && !a.foe && this.hooks.random() < 0.5) this.say(a, alert(a, this.hooks.random), 9)
    a.foe = best?.id
    if (!best) a.crouch = false
  }
  private stroll(a: Actor, dt: number, base: number) {
    const keen = a.kind === 'citizen' || a.home.r > 8
    if (!a.goal && this.hooks.random() < dt * (keen ? 0.16 : 0.05) && base) {
      const t = this.hooks.random() * 6.283,
        r = this.hooks.random() * a.home.r
      a.goal = { x: a.home.x + Math.cos(t) * r, z: a.home.z + Math.sin(t) * r }
      a.path = []
    }
    if (a.goal) {
      if (this.walk(a, a.goal, base * 0.36, dt)) a.goal = undefined
      return
    }
    const off = Math.hypot(a.post.x - a.x, a.post.z - a.z)
    if (!keen && off > 1 && base) this.walk(a, a.post, base * 0.4, dt)
    else {
      a.speed = 0
      if (!keen) a.yaw += gap(a.post.yaw, a.yaw) * Math.min(1, dt * 3)
    }
  }
  private follow(a: Actor, dt: number) {
    const p = this.actors.get(a.captive!)
    if (!p || p.dead) {
      a.captive = undefined
      a.held = 'none'
      return
    }
    a.held = 'cuffed'
    const d = Math.hypot(p.x - a.x, p.z - a.z)
    if (d > 60) {
      a.captive = undefined
      a.held = 'none'
    } else if (d > 2.2) this.walk(a, p, d > 6 ? 8.5 : 5, dt)
    else a.speed = 0
  }
  // Move toward a point. Returns true on arrival or when stuck for good.
  walk(a: Actor, to: { x: number; z: number }, speed: number, dt: number, face?: number) {
    let goal = to
    if (this.terrain.way) {
      const far = Math.hypot(to.x - a.x, to.z - a.z)
      if (far > 1.5) {
        if (
          !a.path.length ||
          Math.hypot(a.path[a.path.length - 1].x - to.x, a.path[a.path.length - 1].z - to.z) > 2.5
        )
          a.path = [...this.terrain.way(a, to)]
        // No way there: head straight for it instead of searching again every moment.
        if (!a.path.length) a.path = [{ x: to.x, z: to.z }]
        while (a.path.length > 1 && Math.hypot(a.path[0].x - a.x, a.path[0].z - a.z) < 0.6) a.path.shift()
        if (a.path[0]) goal = a.path[0]
      }
    }
    const dx = goal.x - a.x,
      dz = goal.z - a.z,
      d = Math.hypot(dx, dz)
    if (d < 0.35) {
      a.speed = 0
      return true
    }
    const go = Math.min(d, speed * dt),
      next = this.terrain.slide(a, { x: a.x + (dx / d) * go, z: a.z + (dz / d) * go }, a.r, a.tall),
      floor = this.terrain.floor(next.x, next.z, a.y),
      real = Math.hypot(next.x - a.x, next.z - a.z)
    // Nobody walks off a cliff or into deep water on their own.
    if (
      !a.captive &&
      (floor < a.y - 2.5 || this.terrain.deep?.(next.x, floor, next.z)) &&
      a.kind !== 'worm'
    ) {
      a.speed = 0
      a.goal = undefined
      return true
    }
    if (real < go * 0.25) {
      // Blocked: sidestep for a moment.
      const s = a.seed % 2 ? 1 : -1,
        alt = this.terrain.slide(a, { x: a.x - (dz / d) * go * s, z: a.z + (dx / d) * go * s }, a.r, a.tall)
      a.x = alt.x
      a.z = alt.z
      if (this.hooks.random() < 0.02) a.seed++
      if (this.hooks.random() < dt * 0.5) a.goal = undefined
    } else {
      a.x = next.x
      a.z = next.z
    }
    if (floor > a.y && floor - a.y < 1) a.y = floor
    const move = Math.atan2(-dx, -dz)
    a.yaw += gap(face ?? move, a.yaw) * Math.min(1, dt * 9)
    a.dir = face === undefined ? 0 : gap(move, a.yaw)
    a.speed = speed
    return false
  }
  private beast(a: Actor, dt: number) {
    const b = beasts[a.kind]!,
      r = this.hooks.random
    if ((a.think -= dt) <= 0) {
      a.think = 0.4 + r() * 0.3
      a.foe = undefined
      let low = { grazer: 0, prowler: 34, worm: 75, crawler: 20, flier: 0 }[a.kind as 'grazer'] ?? 0
      for (const o of this.actors.values()) {
        if (
          o.dead ||
          o.down > 0 ||
          animal(o.kind) ||
          o.essential ||
          (o.y > this.terrain.floor(o.x, o.z, o.y) + 3 && a.kind !== 'flier')
        )
          continue
        // Worms feel engines and running feet.
        const d = Math.hypot(o.x - a.x, o.z - a.z) * (a.kind === 'worm' && o.speed < 3 ? 2.2 : 1)
        if (Math.hypot(o.x - a.home.x, o.z - a.home.z) > a.home.r + 60) continue
        if (d < (a.grudge.has(o.id) ? 60 : low)) {
          low = d
          a.foe = o.id
        }
      }
    }
    const foe = a.foe ? this.actors.get(a.foe) : undefined
    if (a.kind === 'flier') {
      const t = this.time * 0.16 + a.seed,
        x = a.home.x + Math.cos(t) * a.home.r,
        z = a.home.z + Math.sin(t * 1.3) * a.home.r
      a.yaw = Math.atan2(-(x - a.x), -(z - a.z))
      a.x = x
      a.z = z
      a.speed = b.speed
      return
    }
    if (foe) {
      const d = Math.hypot(foe.x - a.x, foe.z - a.z)
      if (d > b.radius + 1.3) this.walk(a, foe, b.speed * (a.kind === 'grazer' ? 1.2 : 1), dt)
      else if (this.time > a.shot) {
        a.shot = this.time + (a.kind === 'worm' ? 2.6 : 1.1)
        this.play(a, 'swing1', 0.7)
        this.harm(foe, b.damage, a)
        this.knock(foe, (foe.x - a.x) / (d || 1), 0.4, (foe.z - a.z) / (d || 1), a.kind === 'worm' ? 13 : 5)
      } else a.speed = 0
      return
    }
    this.stroll(a, dt, b.speed * 0.8)
  }
  townPeople(t: Town) {
    return [...this.actors.values()].filter((a) => a.town === t.id)
  }
}
const lines: Partial<Record<Kind, string[]>> = {
  trooper: ['Contact!', 'Hostile in the open!', 'Cover the square!', 'Drop your weapon!'],
  cyborg: ['Target acquired.', 'Resistance detected.', 'Eliminate.', 'You are obsolete.'],
  bot: ['Halt, halt!', 'Blasting!', 'You are not on the list.', 'Uh, unit?'],
  thug: ['Get them!', 'Wrong neighborhood.', 'That armor looks expensive.'],
  citizen: ['Run!', 'Please, no!', 'Help! Anyone!', 'Not again!'],
  seer: ['Put down your blade.', 'You do not have to do this.'],
  dread: ['Your fear is loud.', 'Kneel.', 'I felt you land.'],
  captain: ['You picked the wrong ship!', 'Nobody boards me twice!'],
  hunter: ['Nothing personal.', 'You are worth a lot.'],
}
const alert = (a: Actor, r: () => number) => {
  const l = lines[a.kind] ?? ['!']
  return l[Math.floor(r() * l.length)]
}
