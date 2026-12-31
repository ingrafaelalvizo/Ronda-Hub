import * as T from 'three'
import type { World } from '../common/stage'
import { gap } from '../common/net'
import { Flock, climate } from './kit'
import { bend, ground, waterLevel, type Land } from './land'
import { prop, type Prop } from './models'
import {
  colors,
  pitch,
  plot,
  producers,
  side,
  span,
  type AttackStyle,
  type Battle,
  type Good,
  type MapCity,
  type Raid,
  type Tile,
  type TownView,
} from './shared'

const cargo: Record<Good, Prop> = { food: 'sack', wood: 'log', rock: 'block', coin: 'chest' }
const troop: Record<AttackStyle, Prop> = { rush: 'swordsman', siege: 'guard', flank: 'rider' }
const coats = [0xb8584a, 0x5d86b0, 0xd9a441, 0x77955a, 0x95699e, 0xcf8258, 0x4f8c8a, 0xe0c9a2].map(
  (c) => new T.Color(c),
)
export const cloth = colors.map((c) => new T.Color(c))
type Agent = {
  town: number
  x: number
  z: number
  yaw: number
  coat: number
  farmer: boolean
  speed: number
  path: [number, number][]
  load?: Good
  goal: number // plot index, -1 when idle
  wait: number
  task: 'rest' | 'go' | 'work' | 'haul'
  phase: number
}
const half = pitch / 2
// Streets run between plots, so every walk follows the grid.
function walk(town: number, x: number, z: number, i: number): [number, number][] {
  const [px, pz] = plot(town, i),
    s = side(town),
    door = pz - s * half,
    cx = Math.floor(town / 2) * span
  const near = (v: number) => cx + (Math.round((v - cx) / pitch - 0.5) + 0.5) * pitch
  const street =
    Math.abs(Math.abs(x - near(x)) - 0) < 0.4 ? near(x) : near((x + px) / 2 + (px > x ? 0.3 : -0.3))
  const line = s * (8.5 - half + Math.round((s * z - 8.5 + half) / pitch) * pitch)
  if (Math.abs(line - door) < 0.2)
    return [
      [x, line],
      [px, door],
      [px, door + s * 0.35],
    ]
  return [
    [x, line],
    [street, line],
    [street, door],
    [px, door],
    [px, door + s * 0.35],
  ]
}
type Squad = {
  raid: Raid
  style: AttackStyle
  path: [number, number][]
  length: number
  born: number
  seen: number
}
type Fight = { b: Battle; start: number; hits: number }
export class Life {
  private flocks = new Map<Prop, Flock>()
  private agents: Agent[] = []
  private squads = new Map<number, Squad>()
  private fights: Fight[] = []
  private known = 0
  private birds = Array.from({ length: 14 }, (_, i) => ({
    a: i * 0.7,
    r: 9 + (i % 5) * 3.2,
    h: 9 + (i % 4) * 1.6,
  }))
  private arrows: { x: number; z: number; tx: number; tz: number; t: number; town: number }[] = []
  constructor(
    readonly w: World,
    readonly land: Land,
    readonly toy: T.Material,
  ) {}
  flock(name: Prop) {
    let f = this.flocks.get(name)
    if (!f) {
      const max = { citizen: 160, farmer: 120, guard: 160, swordsman: 90, stakes: 250, bird: 14 } as Partial<
        Record<Prop, number>
      >
      f = new Flock(
        this.w,
        prop(name),
        this.toy,
        max[name] ?? 90,
        !['bird', 'arrow', 'stakes'].includes(name),
      )
      f.begin()
      this.flocks.set(name, f)
    }
    return f
  }
  begin() {
    this.flocks.forEach((f) => f.begin())
  }
  end() {
    this.flocks.forEach((f) => f.end())
  }
  private people(v: TownView, dt: number, focus: T.Vector3, time: number) {
    const most = v.all.length > 4 ? 16 : 26
    for (const c of v.all) {
      if (c.hidden) continue
      const mine = this.agents.filter((a) => a.town === c.id),
        want = Math.min(most, c.people)
      if (mine.length > want) {
        const gone = mine[mine.length - 1]
        this.agents.splice(this.agents.indexOf(gone), 1)
      } else if (mine.length < want) {
        const homes = c.look.flatMap((p, i) => (p === 'home' ? [i] : [])),
          at = homes[mine.length % Math.max(1, homes.length)] ?? 7,
          [x, z] = plot(c.id, at)
        this.agents.push({
          town: c.id,
          x,
          z: z - side(c.id) * half,
          yaw: 0,
          coat: Math.floor(Math.random() * coats.length),
          farmer: Math.random() < 0.4,
          speed: 1.05 + Math.random() * 0.5,
          path: [],
          goal: -1,
          wait: Math.random() * 5,
          task: 'rest',
          phase: Math.random() * 6,
        })
      }
    }
    for (const a of this.agents) {
      const c = v.all[a.town]
      if (!c || c.hidden) continue
      let stride = 0,
        arm = 0
      const alarm = v.raids.some((r) => r.to === a.town && r.arrive - time < 4.5)
      if (a.path.length) {
        const [tx, tz] = a.path[0],
          dx = tx - a.x,
          dz = tz - a.z,
          d = Math.hypot(dx, dz),
          step = a.speed * dt * (alarm ? 1.9 : a.load ? 0.8 : 1)
        if (d <= step) {
          a.x = tx
          a.z = tz
          a.path.shift()
        } else {
          a.x += (dx / d) * step
          a.z += (dz / d) * step
          a.yaw += gap(Math.atan2(dx, dz), a.yaw) * Math.min(1, dt * 9)
        }
        a.phase += step * 7.5
        stride = alarm ? 1.1 : 0.75
        if (a.load) arm = 1.5
        else if (alarm) arm = 2.7
      } else if ((a.wait -= dt) <= 0) this.next(a, c)
      else if (a.task === 'work') {
        arm = 1.1 + Math.sin(time * 8 + a.phase) * 0.8
      } else a.yaw += Math.sin(time * 0.6 + a.phase) * dt * 0.5
      const y = Math.abs(Math.sin(a.phase)) * 0.045 * stride,
        near = Math.abs(a.x - focus.x) < 42
      if (!near) continue
      this.flock(a.farmer ? 'farmer' : 'citizen').put(
        a.x,
        y + 0.02,
        a.z,
        a.yaw,
        0.98,
        0.98,
        coats[a.coat],
        a.phase,
        stride,
        arm,
      )
      if (a.load)
        this.flock(cargo[a.load]).put(
          a.x + Math.sin(a.yaw) * 0.26,
          y + 0.42,
          a.z + Math.cos(a.yaw) * 0.26,
          a.yaw + (a.load === 'wood' ? Math.PI / 2 : 0),
        )
    }
  }
  private next(a: Agent, c: MapCity) {
    const spot = (list: number[]) => list[Math.floor(Math.random() * list.length)]
    if (a.task === 'go') {
      a.task = 'work'
      a.wait = 2.5 + Math.random() * 3
      a.yaw = side(a.town) > 0 ? 0 : Math.PI
      return
    }
    if (a.task === 'work') {
      a.load = producers[c.look[a.goal] as Tile]?.good
      a.path = walk(a.town, a.x, a.z, 7)
      a.task = 'haul'
      return
    }
    if (a.task === 'haul') a.load = undefined
    const works = c.look.flatMap((p, i) => (producers[p as 'field'] || p === '?' ? [i] : [])),
      rest = c.look.flatMap((p, i) => (p === 'home' || p === 'road' || p === 'wonder' ? [i] : []))
    const work = works.length > 0 && Math.random() < 0.72
    a.goal = work ? spot(works) : (spot(rest) ?? 7)
    a.path = walk(a.town, a.x, a.z, a.goal)
    a.task = work ? 'go' : 'rest'
    a.wait = work ? 0 : 1.5 + Math.random() * 3
  }
  route(from: number, to: number, lane: number): [number, number][] {
    const ax = Math.floor(from / 2) * span,
      bx = Math.floor(to / 2) * span + (lane - 2) * pitch,
      a = side(from),
      b = side(to)
    const gate: [number, number][] = [
      [ax, a * 12],
      [ax, a * 6.45],
    ]
    if (a === b) return [...gate, [bx, a * 6.45], [bx, a * 6.55]]
    // Squads for a far bank cross close to the target, then storm the lane.
    return [...gate, [bx, a * 6.45], [bx, b * 6.5]]
  }
  private squadAt(s: Squad, f: number, back: number): [number, number, number] {
    let left = Math.max(0, f * s.length - back)
    for (let i = 1; i < s.path.length; i++) {
      const [x1, z1] = s.path[i - 1],
        [x2, z2] = s.path[i],
        d = Math.hypot(x2 - x1, z2 - z1)
      if (left <= d || i === s.path.length - 1) {
        const k = d ? Math.min(1, left / d) : 1
        return [x1 + (x2 - x1) * k, z1 + (z2 - z1) * k, Math.atan2(x2 - x1, z2 - z1)]
      }
      left -= d
    }
    return [0, 0, 0]
  }
  private ride(x: number, z: number, v: TownView) {
    if (Math.abs(z - bend(x)) > 5.2) return -1
    const k = Math.round(x / span)
    const bridge = v.bridges[k]
    if (bridge && bridge.owner >= 0 && Math.abs(x - k * span) < 1)
      return 0.18 + 0.95 * Math.cos((z / 6.4) * (Math.PI / 2)) ** 1.2
    return waterLevel
  }
  private march(v: TownView, now: number, time: number) {
    for (const raid of v.raids) {
      const old = this.squads.get(raid.from)
      if (!old || old.raid.depart !== raid.depart || old.raid.to !== raid.to) {
        const path = this.route(raid.from, raid.to, raid.lane)
        let length = 0
        for (let i = 1; i < path.length; i++)
          length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
        this.squads.set(raid.from, {
          raid,
          style: raid.style ?? 'rush',
          path,
          length,
          born: time,
          seen: time,
        })
      } else {
        old.seen = time
        if (raid.style) old.style = raid.style
      }
    }
    for (const [from, s] of this.squads) {
      if (!v.raids.some((r) => r.from === from)) {
        this.squads.delete(from)
        continue
      }
      const { raid } = s,
        f = Math.min(1, (now - raid.depart) / Math.max(1, raid.arrive - raid.depart - 2.6)),
        men = this.flock(troop[s.style])
      let rafted = false
      for (let i = 0; i < raid.men; i++) {
        const row = Math.floor(i / 2),
          [x, z, yaw] = this.squadAt(s, f, row * 0.72 + 0.2)
        const ox = Math.cos(yaw) * (i % 2 ? 0.3 : -0.3),
          oz = -Math.sin(yaw) * (i % 2 ? 0.3 : -0.3)
        const deck = this.ride(x, z, v),
          afloat = deck === waterLevel
        if (afloat && !rafted) {
          rafted = true
          this.flock('raft').put(
            x,
            waterLevel + 0.12 + Math.sin(time * 2) * 0.04,
            z,
            yaw,
            1.05,
            1.05,
            cloth[from],
          )
          if (Math.random() < 0.3) this.w.fx.burst('foam', x, waterLevel + 0.1, z, { n: 1 })
        }
        const y = afloat ? waterLevel + 0.3 : deck > 0 ? deck + 0.1 : ground(x, z)
        const waiting = f >= 1
        const pace = afloat ? 0 : waiting ? 0.25 : 0.9
        const bob = Math.abs(Math.sin(time * 9 + i)) * 0.05 * pace
        men.put(
          x + ox,
          y + bob,
          z + oz,
          yaw,
          1.05,
          1.05,
          cloth[from],
          time * 9 + i,
          pace,
          waiting ? 1.5 + Math.sin(time * 9 + i) * 1.1 : 0,
        )
      }
      const [hx, hz, hyaw] = this.squadAt(s, f, 0)
      if (s.style === 'siege' && this.ride(hx, hz, v) !== waterLevel)
        this.flock('ram').put(hx, 0, hz, hyaw, 0.95, 0.95, cloth[from])
      if (Math.random() < 0.25 && f < 1 && ground(hx, hz) > -0.1)
        this.w.fx.burst('dust', hx, 0.1, hz, { n: 1, size: 0.3 })
      if (raid.arrive - now < 3) this.clash(v, raid.to, raid.lane, raid.arrive - now, time)
    }
  }
  // Defenders line up on the threatened lane, archers fire from the towers behind it.
  private clash(v: TownView, town: number, lane: number, left: number, time: number) {
    const c = v.all[town],
      s = side(town),
      x = Math.floor(town / 2) * span + (lane - 2) * pitch,
      men = Math.min(6, Math.max(2, c.city?.militia ?? 3)),
      f = Math.min(1, Math.max(0, 3 - left))
    for (let i = 0; i < men; i++)
      this.flock('guard').put(
        x + (i - (men - 1) / 2) * 0.55,
        0,
        s * (7.5 + (1 - f) * 2.2),
        s > 0 ? Math.PI : 0,
        1.05,
        1.05,
        cloth[town],
        time * 9,
        f < 1 ? 0.9 : 0.2,
        f < 1 ? 0 : 1.4 + Math.sin(time * 10 + i * 2) * 0.9,
      )
    const towers = c.look.flatMap((p, i) =>
      (p === 'tower' || p === '?') && Math.abs((i % 5) - lane) < 2 ? [i] : [],
    )
    if (Math.random() < 0.12 * towers.length) {
      const [tx, tz] = plot(town, towers[Math.floor(Math.random() * towers.length)])
      this.arrows.push({ x: tx, z: tz, tx: x + Math.random() - 0.5, tz: s * 6.4, t: 0, town })
      this.w.sfx('swipe', { x: tx, y: 2, z: tz }, { gain: 0.5 })
    }
    if (Math.random() < 0.16) {
      this.w.fx.burst('sparks', x + (Math.random() - 0.5) * 2, 0.7, s * 7, { n: 6 })
      this.w.sfx('clank', { x, z: s * 7 }, { gain: 0.6 })
    }
  }
  private aftermath(v: TownView, time: number) {
    for (const b of v.battles) {
      if (b.id <= this.known) continue
      this.known = b.id
      if (v.seconds - b.at > 3) continue
      this.fights.push({ b, start: time, hits: 0 })
      const x = Math.floor(b.to / 2) * span + (b.lane - 2) * pitch,
        z = side(b.to) * 7
      this.w.fx.burst('dust', x, 0.3, z, { n: 22, area: 1.4, size: 0.8 })
      this.w.sfx(b.won ? 'crash' : 'cheer', { x, z }, { range: 90 })
      if (b.won) this.w.fx.burst('embers', x, 0.8, z, { n: 16, area: 1 })
    }
    this.fights = this.fights.filter((f) => time - f.start < 9)
    for (const { b, start } of this.fights) {
      const t = time - start,
        path = this.route(b.from, b.to, b.lane).reverse(),
        s = { path, length: 0 } as unknown as Squad
      for (let i = 1; i < path.length; i++)
        s.length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
      const speed = b.won ? 2.6 : 4.2,
        lost = b.won ? Math.min(b.men, Math.floor(b.defense / 4)) : Math.ceil(b.men / 2)
      const x0 = path[0][0],
        z0 = path[0][1]
      for (let i = 0; i < b.men; i++) {
        const men = this.flock(troop[b.style])
        if (i < lost) {
          // The fallen tip over and vanish in a puff
          if (t < 2.4)
            men.put(
              x0 + (i - lost / 2) * 0.7,
              0.08,
              z0,
              i,
              1.05,
              1.05,
              cloth[b.from],
              0,
              0,
              2.4,
              0,
              -Math.min(1.5, t * 5),
            )
          continue
        }
        const [x, z, yaw] = this.squadAt(s, (t * speed - (i % 4) * 0.6) / s.length, 0)
        if (t * speed > s.length + 2) continue
        const deck = this.ride(x, z, v),
          y = deck === waterLevel ? waterLevel + 0.25 : deck > 0 ? deck + 0.1 : ground(x, z)
        if (deck === waterLevel && i === lost)
          this.flock('raft').put(x, waterLevel + 0.12, z, yaw, 1.05, 1.05, cloth[b.from])
        const ox = (i % 2 ? 0.3 : -0.3) * Math.cos(yaw)
        men.put(
          x + ox,
          y + Math.abs(Math.sin(time * 11 + i)) * 0.07,
          z,
          yaw,
          1.05,
          1.05,
          cloth[b.from],
          time * 11 + i,
          1,
          b.won ? 1.5 : 2.8,
        )
        if (b.won)
          this.flock((['sack', 'log', 'chest', 'block'] as const)[i % 4]).put(
            x + ox + Math.sin(yaw) * 0.28,
            y + 0.45,
            z + Math.cos(yaw) * 0.28,
            yaw,
          )
      }
      if (!b.won && t < 4)
        for (let i = 0; i < 4; i++) {
          const hop = Math.abs(Math.sin(time * 7 + i)) * 0.28
          this.flock('guard').put(
            x0 + (i - 1.5) * 0.6,
            hop,
            side(b.to) * 7.6,
            side(b.to) > 0 ? Math.PI : 0,
            1.05,
            1.05,
            cloth[b.to],
            0,
            0,
            2.8,
          )
        }
    }
    for (const a of this.arrows) {
      a.t += 1 / 34
      const f = Math.min(1, a.t),
        y = 2.4 * (1 - f) + Math.sin(f * Math.PI) * 1.1 + 0.2
      this.flock('arrow').put(
        a.x + (a.tx - a.x) * f,
        y,
        a.z + (a.tz - a.z) * f,
        Math.atan2(a.tx - a.x, a.tz - a.z),
        1,
        1,
        cloth[v.all[a.town]?.crown ?? a.town],
        0,
        0,
        0,
        0,
        -0.5 + f * 1.3,
      )
    }
    this.arrows = this.arrows.filter((a) => a.t < 1.25)
  }
  private boats(v: TownView, now: number, time: number) {
    const blocks = Math.ceil(v.all.length / 2)
    for (let i = 0; i < blocks + 1; i++) {
      const x = (i - 0.5) * span + Math.sin(time * 0.07 + i * 2) * 4,
        z = bend(x) + Math.sin(time * 0.11 + i) * 1.6
      this.flock('skiff').put(
        x,
        waterLevel + 0.06 + Math.sin(time * 1.6 + i) * 0.03,
        z,
        time * 0.09 + i * 2,
        1.1,
        1.1,
        coats[i % coats.length],
        0,
        0,
        0,
        0,
        Math.sin(time * 1.3 + i) * 0.05,
      )
    }
    for (const s of v.ships) {
      const f = Math.min(1, Math.max(0, (now - s.depart) / Math.max(1, s.transit - s.depart)))
      for (const [from, to, shift] of [
        [s.a, s.b, 1],
        [s.b, s.a, -1],
      ] as const) {
        const ax = Math.floor(from / 2) * span + 4,
          bx = Math.floor(to / 2) * span + 4
        if (s.route === 'Barge' || Math.floor(from / 2) !== Math.floor(to / 2)) {
          const x = ax + (bx - ax) * f,
            z = side(from) * 3.8 * (1 - f) + side(to) * 3.8 * f + bend(x)
          const yaw = Math.atan2(bx - ax || 0.001, (side(to) - side(from)) * 3.8)
          this.flock('barge').put(
            x,
            waterLevel + 0.08 + Math.sin(time * 1.8 + shift) * 0.04,
            z + shift * 0.6,
            yaw,
            0.95,
            0.95,
            cloth[from],
            0,
            0,
            0,
            0,
            Math.sin(time * 1.4) * 0.04,
          )
          if (Math.random() < 0.12) this.w.fx.burst('foam', x, waterLevel + 0.08, z, { n: 1, size: 0.3 })
        } else {
          // Carts of porters cross the bridge in single file
          for (let i = 0; i < 4; i++) {
            const k = Math.min(1, Math.max(0, f * 1.25 - i * 0.07)),
              z = side(from) * 9 * (1 - 2 * k),
              x = Math.floor(from / 2) * span + shift * 0.4
            if (k <= 0 || k >= 1) continue
            const deck = Math.abs(z) < 6.4 ? this.ride(x, z, v) : 0,
              y = Math.max(0, deck) + 0.1,
              yaw = side(from) > 0 ? Math.PI : 0
            this.flock('citizen').put(x, y, z, yaw, 0.98, 0.98, cloth[from], time * 9 + i, 0.8, 1.5)
            this.flock((['sack', 'log', 'block', 'chest'] as const)[i]).put(
              x,
              y + 0.42,
              z + Math.cos(yaw) * 0.28,
              yaw,
            )
          }
        }
      }
    }
  }
  private wildlife(dt: number, time: number, focus: T.Vector3, distance: number) {
    for (const s of this.land.sheep) {
      if ((s.next -= dt) < 0) {
        s.next = 3 + Math.random() * 7
        s.walk = Math.random() < 0.5 ? 1.6 : 0
        s.yaw += (Math.random() - 0.5) * 2.4
      }
      if (s.walk > 0) {
        s.walk -= dt
        const x = s.x + Math.sin(s.yaw) * dt * 0.5,
          z = s.z + Math.cos(s.yaw) * dt * 0.5,
          lx = Math.abs(x - Math.round(x / span) * span)
        if (Math.abs(z) > 8 && Math.abs(z) < 47 && (lx > 10.4 || Math.abs(z) > 29)) {
          s.x = x
          s.z = z
        } else s.yaw += 2
      }
      this.flock('sheep').put(
        s.x,
        ground(s.x, s.z),
        s.z,
        s.yaw,
        1.25,
        1.25,
        undefined,
        time * 10,
        s.walk > 0 ? 0.6 : 0,
      )
    }
    if (climate.night.value < 0.6 && distance > 25)
      for (const b of this.birds) {
        const a = b.a + time * 0.16
        this.flock('bird').put(
          focus.x + Math.cos(a) * b.r,
          b.h + Math.sin(time * 5 + b.a * 9) * 0.12,
          Math.sin(a) * b.r * 0.8 + focus.z * 0.4,
          -a,
          1.3,
          1.3 + Math.sin(time * 9 + b.a * 5) * 0.6,
        )
      }
  }
  update(v: TownView, now: number, dt: number, time: number, focus: T.Vector3, distance: number) {
    this.people(v, dt, focus, now)
    this.march(v, now, time)
    this.aftermath(v, time)
    this.boats(v, now, time)
    this.wildlife(dt, time, focus, distance)
    for (const b of v.bridges) {
      const x = b.id * span
      if (b.owner < 0) this.flock('landing').put(x, 0, 0)
      else {
        this.flock('bridge').put(x, 0, 0, 0, 1, 1, cloth[b.owner])
        for (let i = 0; i < Math.min(6, b.guards); i++) {
          const z = (Math.floor(i / 2) - 1) * 1.6
          this.flock('guard').put(
            x + (i % 2 ? 0.55 : -0.55),
            0.28 + 0.95 * Math.cos((z / 6.4) * (Math.PI / 2)) ** 1.2,
            z,
            i % 2 ? Math.PI / 2 : -Math.PI / 2,
            1,
            1,
            cloth[b.owner],
          )
        }
      }
    }
    for (const c of v.all)
      if (!c.hidden)
        this.flock('dock').put(
          Math.floor(c.id / 2) * span + 6.4,
          -0.02,
          side(c.id) * 6.1,
          side(c.id) > 0 ? Math.PI : 0,
        )
  }
}
