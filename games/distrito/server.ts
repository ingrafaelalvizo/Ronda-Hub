import type { GameContext } from '../../packages/game-sdk'
import { backlog, catchUp, match, clamp, rng } from '../common/net'
import { kits, limits, storm, trainAt, Unit, zones, edge, type V } from './map'
import {
  armor,
  bases,
  coreEdge,
  coreGoal,
  drop,
  homeFlag,
  modeOf,
  newCore,
  playFlags,
  solo,
  stands,
  type Core,
} from './objectives'
import { seedOf, stormAt } from './weather'
import {
  Field,
  Structure,
  bit,
  direction,
  drive,
  startReload,
  traceRound,
  eyes,
  idle,
  norm,
  plus,
  roofed,
  trainTouches,
  unpack,
  vector,
  type Block,
  type Input,
  type Shot,
} from './blocks'
import { apart, flowField, mind, openCell, think, weatherSense, levels, type Mind } from './bots'

export type Mark = {
  n: number
  t: number
  target: string
  damage: number
  head: boolean
  through: boolean
  distance: number
  gain: number // storm charge earned
  tag: string
  x: number
  y: number
  z: number
}
export type Bearing = { angle: number; t: number; n: number; power: number }
export type Bomb = V & {
  id: number
  owner: string
  team: number
  kind: string
  velocity: V
  fuse: number
  stuck: boolean
}
export type Burst = V & {
  n: number
  t: number
  kind:
    | 'blast'
    | 'breach'
    | 'pulse'
    | 'launch'
    | 'barrel'
    | 'glass'
    | 'rock'
    | 'fall'
    | 'capture'
    | 'bolt'
    | 'core'
    | 'zap'
  owner: string
  links?: V[] // bolt: people reached through the wet street
}
// A marked circle that a bolt will hit at `at`. Owner is empty for natural lightning.
export type Strike = V & { id: number; owner: string; team: number; at: number; born: number; r: number }
export type Kill = {
  n: number
  t: number
  by: string
  team: number
  hit: string
  with: string
  head: boolean
  assist: string
}
export type Honor = { title: string; id: string; value: string }
type Seat = { queue: (Input & { seq: number })[]; seen: number; credit: number; starve: number; held: Input }
const spots = [
  [24, 20],
  [-22, 30],
  [22, 46],
  [-24, 14],
]

export default (ctx: GameContext) =>
  match(ctx, (r) => {
    const rail = r.options.arena === 'rail',
      fill = r.solo ? 8 : clamp(Number(r.options.fill) || 0, 0, 10),
      objective = modeOf(r.solo ? r.options.exercise : r.options.mode),
      hill = objective === 'hill',
      ffa = solo(objective),
      core: Core | null = objective === 'core' ? newCore(0) : null,
      seed = seedOf(r.ctx.matchId),
      random = rng(seed * 7919 + 17),
      flags = objective === 'ctf' ? [homeFlag(0), homeFlag(1)] : [],
      field = new Field(rail),
      frame = new Structure(field)
    const damage = new Map<number, number>(),
      dirty = new Map<number, { at: number; by: string }>(),
      falling = new Map<number, { at: number; by: string }>()
    const seats = new Map<string, Seat>(),
      minds = new Map<string, Mind>(),
      absent = new Map<string, Unit>(),
      wounds = new Map<string, Map<string, number>>(),
      trail = new Map<string, { t: number; x: number; y: number; z: number; slide: number }[]>()
    const incoming = new Map<string, Bearing[]>(),
      fatal = new Map<string, Kill>(),
      confirmed = new Map<string, Mark>(),
      eliminations = new Map<string, Mark>(),
      tapped = new Map<string, Set<string>>()
    const a: Unit[] = [],
      score: number[] = Array(ffa ? 10 : 2).fill(0),
      captures = [0, 0],
      bombs: Bomb[] = [],
      strikes: Strike[] = [],
      bursts: Burst[] = [],
      feed: Kill[] = []
    const routes = new Map<number[], ReturnType<typeof flowField>>()
    const route = (target: number[]) => {
      if (!routes.has(target)) routes.set(target, flowField(field, target))
      return routes.get(target)!
    }
    const cells = new Map<string, { goal: number[]; go: ReturnType<typeof flowField> }>()
    // Short routes to a moving core. Neighbours share one search.
    const chase = (x: number, z: number) => {
      const goal = openCell(field, x, z),
        key = goal.join()
      let c = cells.get(key)
      if (!c) {
        if (cells.size > 40) cells.delete(cells.keys().next().value!)
        cells.set(key, (c = { goal, go: flowField(field, goal, 26000) }))
      }
      return c
    }
    let ruin = field.encode(),
      zone = 0,
      owner = -1,
      signal = 0,
      deadline = 32,
      n = 0,
      navUpdate = 0,
      skill = !fill ? 1 : r.options.bots === 'easy' ? 0 : r.options.bots === 'hard' ? 2 : 1,
      extra = false,
      sky = stormAt(0, seed),
      nextSky = 0,
      seenBroken = 0,
      over: { t: number; winner: number; honors: Honor[] } | null = null
    const find = (id: string) => a.find((u) => u.id === id)
    function event(p: V, kind: Burst['kind'], owner = '', links?: V[]) {
      bursts.push({
        x: p.x,
        y: p.y,
        z: p.z,
        kind,
        n: ++n,
        t: r.time,
        owner,
        ...(links?.length ? { links } : {}),
      })
      if (bursts.length > 38) bursts.shift()
    }
    function charge(u: Unit, amount: number) {
      const gain = Math.min(100 - u.volt, amount)
      u.volt += gain
      return Math.round(gain)
    }
    function mark(p: V, owner: Unit | null, radius: number, delay: number) {
      if (strikes.length > 12) return
      strikes.push({
        id: ++n,
        x: p.x,
        y: p.y,
        z: p.z,
        r: radius,
        owner: owner?.id ?? '',
        team: owner?.team ?? -1,
        born: r.time,
        at: r.time + delay,
      })
    }
    // Thunderstrike lands where the crosshair meets a wall, a roof or the street.
    function call(u: Unit) {
      const from = eyes(u),
        dir = direction(u.aim, u.up),
        hit = field.probe(from, dir, 72)
      let dist = hit.b ? Math.max(1, hit.dist - 0.4) : dir.y > -0.02 ? 40 : 72
      if (dir.y < 0) dist = Math.min(dist, -from.y / dir.y)
      const p = plus(from, dir, dist)
      p.x = clamp(p.x, -edge, edge)
      p.z = clamp(p.z, -edge, edge)
      p.y = Math.max(0, field.probe(vector(p.x, p.y + 0.3, p.z), vector(0, -1, 0), 90).end.y)
      mark(p, u, storm.radius, storm.delay)
    }
    function bolt(s: Strike) {
      const sky = !s.owner,
        by = find(s.owner),
        roof = field.probe(vector(s.x, s.y + 0.6, s.z), vector(0, 1, 0), 60).b,
        top = Math.max(0, field.probe(vector(s.x, 64, s.z), vector(0, -1, 0), 64.5).end.y),
        links: V[] = []
      const reach = sky ? 0 : 12 + 14 * (stormAt(r.time, seed).water / 0.56)
      const open = a.filter((v) => v.respawn <= 0 && !roofed(field, v))
      const hit = new Set<Unit>()
      for (const v of open) {
        const d = Math.hypot(v.x - s.x, v.z - s.z)
        if (d > s.r || (by && v.team === by.team)) continue
        hit.add(v)
        hurt(v, (sky ? 74 : 145) * (1 - 0.45 * (d / s.r)), {
          by: s.owner,
          tag: sky ? 'Lightning' : 'Thunderstrike',
          from: { x: s.x, y: top + 3, z: s.z },
          gun: sky ? 'sky' : 'strike',
        })
      }
      // Current runs along the wet street to anyone standing in it.
      if (reach && s.y < 0.5)
        for (const v of open) {
          if (links.length > 4 || hit.has(v) || v.y > 0.5 || v.respawn > 0) continue
          if ((by && v.team === by.team) || Math.hypot(v.x - s.x, v.z - s.z) > s.r + reach) continue
          links.push(vector(v.x, v.y + 0.9, v.z))
          hurt(v, 36, {
            by: s.owner,
            tag: 'Wet street',
            from: { x: s.x, y: s.y, z: s.z },
            gun: 'strike',
          })
        }
      event(vector(s.x, top, s.z), 'bolt', s.owner, links)
      // The bolt spends itself on a roof and tears it open.
      for (const q of field.blocks) {
        if (!q.limit || !field.alive[q.i]) continue
        if (Math.hypot(q.x - s.x, q.z - s.z) > s.r * (roof ? 0.85 : 0.6) || Math.abs(q.y - top) > 2.2)
          continue
        if (q.kind === 'canister') falling.set(q.i, { at: r.time + 0.1, by: s.owner })
        else shatter(q, sky ? 130 : 420, s.owner)
      }
    }
    function storming() {
      sky = stormAt(r.time, seed)
      for (let i = strikes.length - 1; i >= 0; i--) if (r.time >= strikes[i].at) bolt(strikes.splice(i, 1)[0])
      if (sky.kind !== 'lightning' || sky.power < 0.6 || sky.left < 2 || r.time < nextSky) return
      nextSky = r.time + 0.5 + random() * 0.75
      const living = a.filter((u) => u.respawn <= 0 && u.protect <= 0)
      if (!living.length) return
      const u = living[Math.floor(random() * living.length)],
        angle = random() * Math.PI * 2,
        d = 1 + random() * 8
      const p = vector(
        clamp(u.x + u.vx * 0.6 + Math.sin(angle) * d, -edge, edge),
        0,
        clamp(u.z + u.vz * 0.6 + Math.cos(angle) * d, -edge, edge),
      )
      p.y = Math.max(0, field.probe(vector(p.x, 64, p.z), vector(0, -1, 0), 64.5).end.y)
      mark(p, null, 4.2, 1.35)
    }
    function release(u: Unit, thrown: boolean) {
      if (!core || core.carrier !== u.id) return
      u.core = false
      const d = direction(u.aim, u.up),
        from = eyes(u)
      Object.assign(core, {
        carrier: '',
        by: u.id,
        rest: false,
        thrown: thrown ? r.time : -9,
        until: r.time + 14,
        x: u.x + (thrown ? d.x * 0.5 : 0),
        y: thrown ? from.y : u.y + 1.1,
        z: u.z + (thrown ? d.z * 0.5 : 0),
        vx: thrown ? d.x * 23 + u.vx * 0.4 : u.vx * 0.3,
        vy: thrown ? d.y * 23 + 3.4 : 4,
        vz: thrown ? d.z * 23 + u.vz * 0.4 : u.vz * 0.3,
      })
    }
    function moveCore(dt: number) {
      if (!core) return
      const holder = find(core.carrier)
      if (core.carrier && !holder) Object.assign(core, { carrier: '', until: r.time + 14, rest: false })
      if (holder) {
        Object.assign(core, { x: holder.x, y: holder.y + 1.1, z: holder.z })
        holder.marked = Math.max(holder.marked, 0.2)
        holder.hill += dt
        holder.links += dt
        score[holder.team] = holder.hill
        owner = holder.team
        if (Math.hypot(holder.x, holder.z) > coreEdge) {
          holder.core = false
          recall()
        }
        return
      }
      owner = -1
      if (!core.rest) {
        core.vy -= 20 * dt
        const v = vector(core.vx, core.vy, core.vz),
          l = norm(v) || 1,
          hit = field.probe(core, plus(vector(), v, 1 / l), l * dt + 0.25)
        if (hit.b) {
          const q = hit.b,
            k = [
              Math.abs(hit.end.x - q.x) / q.w,
              Math.abs(hit.end.y - q.y) / q.h,
              Math.abs(hit.end.z - q.z) / q.d,
            ],
            axis = (['vx', 'vy', 'vz'] as const)[k.indexOf(Math.max(...k))]
          core[axis] *= -0.45
          core.vx *= 0.75
          core.vz *= 0.75
          if (axis === 'vy' && Math.abs(core.vy) < 2) core.vy = 0
        } else Object.assign(core, plus(core, v, dt))
        if (core.y < 0.6) {
          core.y = 0.6
          core.vy = Math.abs(core.vy) * 0.42
          core.vx *= 0.7
          core.vz *= 0.7
          if (core.vy < 1.4) core.rest = Math.hypot(core.vx, core.vz) < 1
        }
      }
      if ((core.until && r.time >= core.until) || Math.hypot(core.x, core.z) > coreEdge) return recall()
      for (const u of a) {
        if (u.respawn > 0) continue
        const near = Math.hypot(u.x - core.x, u.z - core.z),
          high = Math.abs(u.y + 0.9 - core.y),
          fresh = r.time - core.thrown
        if (u.id === core.by && fresh < 0.7) continue
        if (fresh < 1.1 && Math.hypot(core.vx, core.vz) > 9 && u.id !== core.by && near < 1.5 && high < 1.3) {
          // A thrown core shocks whoever it meets, then drops at their feet.
          const by = find(core.by)
          event(core, 'zap', core.by)
          core.thrown = -9
          core.vx *= -0.2
          core.vz *= -0.2
          hurt(u, 45, { by: core.by, tag: 'Core shock', from: { ...core }, gun: 'core' })
          if (by) charge(by, 20)
          return
        }
        if (near > 1.7 || high > 2 || (r.time < 2 && core.until === 0)) continue
        Object.assign(core, { carrier: u.id, until: 0, rest: false, vx: 0, vy: 0, vz: 0 })
        u.core = true
        u.protect = 0
        event(core, 'core', u.id)
        return
      }
    }
    function recall() {
      if (!core) return
      event(core, 'zap', '')
      const far = stands
        .map((_, i) => i)
        .filter((i) => Math.hypot(stands[i][0] - core.x, stands[i][1] - core.z) > 12)
      Object.assign(core, newCore(far[Math.floor(random() * far.length)] ?? 0))
      event(core, 'core', '')
    }
    function shatter(b: Block, power: number, by = '', fall = false) {
      if (!b.limit || !field.alive[b.i]) return
      const hp = (damage.get(b.i) ?? b.limit) - power
      if (hp > 0) {
        damage.set(b.i, hp)
        return
      }
      field.remove(b.i)
      falling.delete(b.i)
      const u = find(by)
      if (u) u.walls++
      if (!navUpdate) navUpdate = r.time + 0.4
      if (b.building >= 0 && b.kind !== 'canister' && !dirty.has(b.building))
        dirty.set(b.building, { at: r.time + 0.12, by })
      if (b.kind === 'canister') return void explode(b, by, 'barrel')
      if (!fall) event(b, b.kind === 'window' || b.kind === 'skylight' ? 'glass' : 'rock', by)
    }
    function collapse() {
      for (const [building, d] of dirty) {
        if (r.time < d.at) continue
        dirty.delete(building)
        const list = frame.unstable(building).filter((b) => !falling.has(b.i))
        list.forEach((b, i) => falling.set(b.i, { at: r.time + 0.1 + Math.min(0.9, i * 0.035), by: d.by }))
        if (list.length > 3) event(list[0], 'fall', d.by)
      }
      const crushed = new Map<Unit, string>()
      for (const [i, f] of falling) {
        if (r.time < f.at) continue
        const b = field.blocks[i]
        shatter(b, 1e4, f.by, true)
        falling.delete(i)
        if (b.kind !== 'deck') continue
        for (const u of a)
          if (
            Math.abs(u.x - b.x) < b.w / 2 + 0.4 &&
            Math.abs(u.z - b.z) < b.d / 2 + 0.4 &&
            b.y > u.y + 1.5 &&
            b.y < u.y + 7
          )
            crushed.set(u, f.by)
      }
      for (const [u, by] of crushed)
        hurt(u, 34, { by, tag: 'Floor collapse', from: { ...u, y: u.y + 5 }, gun: 'rubble' })
    }
    function spawn(u: Unit, i: number) {
      const sign = u.team === 0 ? 1 : -1
      let x = [0, -2.7, 2.7, 7.3, -7.3][i % 5] * sign,
        z = sign * 19.5
      const threat = (x: number, z: number) =>
        Math.min(
          ...a.filter((v) => v.team !== u.team && v.respawn <= 0).map((v) => Math.hypot(v.x - x, v.z - z)),
          99,
        )
      const target = core
        ? Math.hypot(core.x, core.z) > 40
          ? [0, 0]
          : [core.x, core.z]
        : flags.length
          ? bases[u.team]
          : zones[zone]
      if (ffa || flags.length || objective === 'team' || (zone > 0 && u.deaths > 0)) {
        let best = -Infinity
        // Spread rivals around the hill and use separate approaches for
        // team games. Test actual structures, including surviving fragments.
        for (let attempt = 0; attempt < 40; attempt++) {
          const angle = ffa
            ? ((u.team + attempt * 3.83) * Math.PI) / 5
            : (u.team === 0 ? 0 : Math.PI) + Math.sin((attempt + i) * 2.7) * 1.08
          const radius = (flags.length ? 11 : objective === 'team' ? 32 : core ? 20 : 25) + (attempt % 4) * 4
          const px = target[0] + Math.sin(angle) * radius,
            pz = target[1] + Math.cos(angle) * radius
          if (
            Math.abs(px) > edge - 2 ||
            Math.abs(pz) > edge - 2 ||
            field
              .near(px, pz)
              .some(
                (b) =>
                  b.y - b.h / 2 < 2 &&
                  Math.abs(b.x - px) < b.w / 2 + 0.75 &&
                  Math.abs(b.z - pz) < b.d / 2 + 0.75,
              )
          )
            continue
          if (a.some((v) => v !== u && v.respawn <= 0 && Math.hypot(v.x - px, v.z - pz) < 3)) continue
          const merit = Math.min(threat(px, pz), 32) - attempt * 0.04
          if (merit > best) {
            x = px
            z = pz
            best = merit
          }
        }
      } else if (threat(x, z) < 12) {
        const [sx, sz] = spots.toSorted(
          (p, q) => threat(q[0] * sign, q[1] * sign) - threat(p[0] * sign, p[1] * sign),
        )[0]
        x = sx * sign + (i % 3) - 1
        z = sz * sign
      }
      const { volt } = u,
        fresh = new Unit()
      for (const k of [
        'id',
        'team',
        'bot',
        'next',
        'skin',
        'flags',
        'hill',
        'kills',
        'deaths',
        'assists',
        'score',
        'best',
        'walls',
        'links',
        'far',
        'serial',
        'deathCount',
        'ack',
        'casts',
      ] as const)
        (fresh as unknown as Record<string, unknown>)[k] = u[k]
      Object.assign(u, fresh, {
        x,
        z,
        aim:
          objective === 'control' && !zone
            ? u.team
              ? Math.PI
              : 0
            : Math.atan2(target[0] - x, z - target[1]),
        kit: u.next,
        protect: r.solo && !u.bot ? 6 : 2,
        ammo: kits[u.next].max,
        volt: u.deathCount ? Math.max(30, volt * 0.7) : 30,
      })
      wounds.delete(u.id)
      trail.delete(u.id)
      incoming.delete(u.id)
      fatal.delete(u.id)
    }
    function add(id: string, bot = false) {
      const old = absent.get(id),
        u = old ?? new Unit()
      absent.delete(id)
      const crew = (team: number) => a.filter((v) => v.team === team).length
      if (ffa) {
        if (!old || crew(u.team)) u.team = score.findIndex((_, i) => !crew(i))
        score[u.team] = u.hill
      } else if (!old || crew(old.team) > crew(1 - old.team)) u.team = crew(1) < crew(0) ? 1 : 0
      if (!old) u.skin = a.length % armor.length
      u.id = id
      u.bot = bot
      if (bot) {
        u.next = [0, 1, 3, 2][a.length % 4]
        minds.set(id, mind(a.length))
      } else seats.set(id, { queue: [], seen: 0, credit: 8, starve: 0, held: idle(u) })
      u.ack = 0
      spawn(u, crew(u.team))
      a.push(u)
    }
    type Hit = { by?: string; head?: boolean; through?: boolean; tag?: string; from: V; gun: string }
    function hurt(v: Unit, hp: number, h: Hit) {
      const by = find(h.by ?? '')
      if (over || v.protect > 0 || v.respawn > 0 || (by && by.team === v.team && by !== v)) return
      hp = Math.min(v.hp, Math.max(1, Math.round(hp)))
      v.calm = 5
      const angle = Math.atan2(h.from.x - v.x, v.z - h.from.z)
      const power = Math.min(1, 0.3 + hp / 85)
      v.impact = { angle, power, head: !!h.head, n: ++n }
      if (!v.bot) {
        // Merge bursts from one direction, keeping simultaneous flanks legible.
        const recent = (incoming.get(v.id) ?? []).filter(
          (e) => r.time - e.t < 1 && Math.cos(e.angle - angle) < 0.95,
        )
        incoming.set(v.id, [...recent.slice(-3), { angle, power, t: r.time, n }])
      }
      v.hp -= hp
      const earned = h.gun === 'strike' ? 0 : hp * 0.17,
        fatalHit = v.hp <= 0
      let gain = 0
      if (by && by !== v) {
        const full = fatalHit && (by.streak + 1) % 3 === 0
        gain = charge(by, full ? 100 : earned + (fatalHit ? 20 : 0))
      }
      const mark: Mark = {
        n: ++n,
        t: r.time,
        target: v.id,
        damage: hp,
        head: !!h.head,
        distance: Math.round(apart(h.from, v)),
        through: !!h.through,
        gain,
        tag: h.tag ?? '',
        x: v.x,
        y: v.y + 1.9,
        z: v.z,
      }
      if (by && by !== v) {
        if (!by.bot) confirmed.set(by.id, mark)
        const list = wounds.get(v.id) ?? new Map<string, number>()
        wounds.set(v.id, list.set(by.id, r.time))
      }
      if (v.hp > 0) return
      v.respawn = 2.45
      v.deathCount++
      v.deaths++
      drop(flags, v, r.time)
      release(v, false)
      v.hook = 0
      v.reload = 0
      v.slide = -1
      const dx = v.x - h.from.x,
        dz = v.z - h.from.z,
        l = Math.hypot(dx, dz) || 1
      v.fallen = { x: dx / l, z: dz / l, head: !!h.head }
      const helper =
        [...(wounds.get(v.id) ?? [])].find(([id, t]) => id !== by?.id && r.time - t < 8)?.[0] ?? ''
      const friend = find(helper)
      if (friend) {
        friend.assists++
        friend.score += 5
      }
      if (by && by !== v) {
        by.kills++
        if (objective === 'team') score[by.team]++
        by.streak++
        by.best = Math.max(by.best, by.streak)
        by.score += 15
        by.far = Math.max(by.far, h.gun === 'gun' ? Math.round(apart(by, v)) : 0)
        if (!by.bot) eliminations.set(by.id, mark)
      }
      const kill = {
        n: ++n,
        t: r.time,
        by: by && by !== v ? by.id : '',
        team: by?.team ?? -1,
        hit: v.id,
        with: h.gun === 'gun' && by ? 'kit' + by.kit : h.gun,
        head: !!h.head,
        assist: helper,
      }
      if (!v.bot) fatal.set(v.id, kill)
      feed.push(kill)
      if (feed.length > 5) feed.shift()
    }
    const pose = (u: Unit) => (!u.grounded ? 'Airborne' : u.slide > 0 ? 'Slide' : '')
    // Where a target stood on the shooter's screen, at most 0.3 s ago.
    function past(v: Unit, t: number) {
      const list = trail.get(v.id)
      if (!list?.length || t >= r.time) return v
      const at = Math.max(t, r.time - 0.3)
      for (let i = list.length - 1; i > 0; i--)
        if (list[i - 1].t <= at) {
          const p = list[i - 1],
            q = list[i],
            f = clamp((at - p.t) / (q.t - p.t || 1), 0, 1)
          return {
            x: p.x + (q.x - p.x) * f,
            y: p.y + (q.y - p.y) * f,
            z: p.z + (q.z - p.z) * f,
            slide: q.slide,
          }
        }
      return list[0]
    }
    function fire(u: Unit, shot: Shot, t: number) {
      const kit = kits[u.kit],
        total = new Map<Unit, { hp: number; head: boolean; through: boolean }>(),
        targets = a
          .filter((v) => v.team !== u.team && v.respawn <= 0 && v.protect <= 0)
          .map((v) => ({ v, p: past(v, t) }))
      shot.rays.forEach((ray, k) => {
        const wall = traceRound(field, shot.origin, ray, u.kit),
          horiz = Math.max(0.02, Math.hypot(ray.x, ray.z))
        let limit = wall.dist,
          target: Unit | undefined,
          head = false
        for (const { v, p } of targets) {
          const x = p.x - shot.origin.x,
            z = p.z - shot.origin.z,
            d = (x * ray.x + z * ray.z) / (horiz * horiz),
            h = (shot.origin.y + ray.y * d - p.y) / (p.slide > 0 ? 0.57 : 1)
          if (d <= 0 || d > limit || h < 0.03 || h > 1.97) continue
          if (Math.abs(x * ray.z - z * ray.x) / horiz > (h > 1.51 ? 0.28 : 0.4)) continue
          target = v
          head = h > 1.51
          limit = d
        }
        if (!k) u.firePoint = plus(shot.origin, ray, limit)
        const pass = wall.through && limit > wall.through.dist ? wall.through : undefined
        const energy = kit.power * (pass ? wall.retained : 1)
        if (pass) shatter(pass.b, kit.power * kit.wall, u.id)
        if (target) {
          const fade = 1 - 0.5 * clamp((limit - kit.near) / (kit.range - kit.near + 0.01), 0, 1)
          const one = Math.round(energy * fade * (u.bot ? levels[skill].damage : head ? kit.head : 1)),
            sum = total.get(target) ?? { hp: 0, head: false, through: false }
          total.set(target, { hp: sum.hp + one, head: sum.head || head, through: sum.through || !!pass })
        } else if (wall.b) shatter(wall.b, energy * kit.wall * (wall.b.kind === 'column' ? 0.3 : 1), u.id)
      })
      for (const [v, { hp, head, through }] of total)
        hurt(v, hp, { by: u.id, head, through, tag: pose(u), from: { x: u.x, y: u.y, z: u.z }, gun: 'gun' })
    }
    function throwTool(u: Unit) {
      if (u.core && u.respawn <= 0 && !over) return release(u, true)
      if (u.charge > 0 || u.respawn > 0 || over || bombs.length > 30) return
      const kit = kits[u.kit],
        dart = kit.gadget === 'pulse'
      u.charge = kit.recharge
      u.protect = 0
      const velocity = plus(
        vector(0.3 * u.vx, (dart ? 1 : 4) + 0.26 * u.vy, 0.3 * u.vz),
        direction(u.aim, u.up),
        dart ? 40 : 24,
      )
      bombs.push({
        ...eyes(u),
        id: ++n,
        owner: u.id,
        team: u.team,
        kind: kit.gadget,
        velocity,
        stuck: false,
        fuse: { bomb: 1.5, breach: 2.2, pulse: 2, blast: 1.1 }[kit.gadget],
      })
    }
    function explode(b: V, by: string, kind: 'blast' | 'breach' | 'launch' | 'barrel') {
      const spec = {
        blast: { radius: 6.7, walls: 265, fall: 35, hurt: 148, reach: 8, push: 2 },
        breach: { radius: 7.4, walls: 520, fall: 58, hurt: 110, reach: 6, push: 2 },
        launch: { radius: 3, walls: 60, fall: 12, hurt: 26, reach: 8, push: 3.6 },
        barrel: { radius: 5, walls: 230, fall: 38, hurt: 120, reach: 6.5, push: 2.4 },
      }[kind]
      event(b, kind, by)
      for (const q of field.blocks) {
        if (!q.limit || !field.alive[q.i]) continue
        const d = Math.hypot(
          Math.max(0, Math.abs(q.x - b.x) - q.w / 2),
          Math.max(0, Math.abs(q.y - b.y) - q.h / 2),
          Math.max(0, Math.abs(q.z - b.z) - q.d / 2),
        )
        if (d >= spec.radius) continue
        // Barrels chain with a short delay.
        if (q.kind === 'canister') falling.set(q.i, { at: r.time + 0.12 + d * 0.03, by })
        else shatter(q, spec.walls - d * spec.fall, by)
      }
      const shooter = find(by)
      for (const v of a) {
        if (v.respawn > 0) continue
        const delta = plus(eyes(v), b, -1),
          far = norm(delta)
        if (far > spec.reach || !field.sees(plus(b, vector(0, 0.25, 0)), eyes(v))) continue
        if (v.team !== shooter?.team)
          hurt(v, spec.hurt * (1 - far / (spec.reach * 1.15)), {
            by,
            tag: {
              blast: 'Frag bomb',
              breach: 'Wall charge',
              launch: 'Launch charge',
              barrel: 'Fuel barrel',
            }[kind],
            from: { ...b },
            gun: kind,
          })
        if (v !== shooter && v.team === shooter?.team && kind !== 'launch') continue
        const push = (spec.reach - far) * spec.push
        v.grounded = false
        v.carry = 0.5
        // Chain reactions never stack vertical launches. Only the runner's
        // dedicated charge can lift someone above a standing jump.
        const lift = kind === 'launch' ? Math.min(10.4, push * 0.52) : Math.min(4.5, push * 0.42)
        v.vy = Math.max(v.vy, lift)
        v.vx += (delta.x * push) / Math.max(far, 0.4)
        v.vz += (delta.z * push) / Math.max(far, 0.4)
      }
    }
    function bombStep(dt: number) {
      for (let i = bombs.length - 1; i >= 0; i--) {
        const b = bombs[i],
          v = b.velocity
        if (!b.stuck) {
          v.y -= (b.kind === 'pulse' ? 6 : 18) * dt
          const l = norm(v),
            hit = field.probe(b, plus(vector(), v, 1 / (l || 1)), l * dt)
          if (hit.b) {
            b.fuse = Math.min(b.fuse, b.kind === 'breach' ? 0.85 : 0.3)
            Object.assign(b, plus(hit.end, v, -0.06 / (l || 1)))
            b.velocity = vector()
            b.stuck = true
          } else if (b.y + dt * v.y < 0.105) {
            b.y = 0.105
            v.y *= -0.39
            v.x *= 0.73
            v.z *= 0.73
          } else Object.assign(b, plus(b, v, dt))
        }
        if ((b.fuse -= dt) > 0) continue
        bombs.splice(i, 1)
        if (b.kind === 'pulse') {
          event(b, 'pulse', b.owner)
          for (const v of a) if (v.team !== b.team && apart(v, b) < 24) v.marked = 4
        } else explode(b, b.owner, b.kind === 'bomb' ? 'blast' : b.kind === 'blast' ? 'launch' : 'breach')
      }
    }
    // Keyboard state from the shared input packets. Used until the client sends sequenced moves.
    function fallback(u: Unit): Input {
      const pad = r.pad(u.id),
        tap = tapped.get(u.id),
        key = (...s: string[]) => s.some((k) => pad.keys.includes(k) || tap?.has(k))
      tapped.delete(u.id)
      const live = pad.t >= 0
      return {
        x: pad.x,
        y: pad.y,
        aim: live ? pad.aim : u.aim,
        up: live ? clamp(pad.up, -1.5, 1.5) : u.up,
        t: r.time,
        bits:
          (key('Space') ? bit.jump : 0) |
          (key('ControlLeft', 'ControlRight', 'KeyC') ? bit.slide : 0) |
          (key('ShiftLeft', 'ShiftRight') ? bit.sprint : 0) |
          (key('Mouse0') ? bit.fire : 0) |
          (key('KeyQ') ? bit.grapple : 0) |
          (key('KeyX', 'KeyF') ? bit.strike : 0) |
          (key('Mouse2') ? bit.ads : 0) |
          (key('KeyR') ? bit.reload : 0) |
          (key('KeyG') ? bit.tool : 0),
      }
    }
    function run(u: Unit, i: Input, dt: number) {
      if (over) i = { ...i, bits: i.bits & ~(bit.fire | bit.tool | bit.strike) }
      drive(
        u,
        field,
        i,
        dt,
        (b) => shatter(b, 1000, u.id),
        (s) => fire(u, s, i.t),
        sky,
        () => call(u),
      )
      if (i.bits & bit.tool) throwTool(u)
    }
    function control(u: Unit, dt: number) {
      const seat = seats.get(u.id)
      if (!seat) return
      if (!seat.seen) return run(u, fallback(u), dt)
      seat.credit = Math.min(backlog, seat.credit + 1)
      let steps = catchUp(seat.queue.length)
      while (steps-- && seat.credit >= 1 && seat.queue.length) {
        const i = seat.queue.shift()!
        seat.credit--
        seat.starve = 0
        seat.held = i
        u.ack = i.seq
        run(u, i, dt)
      }
      // A silent client keeps falling and stops acting instead of freezing in place.
      if ((seat.starve += dt) > 0.25) run(u, { ...idle(u), t: r.time }, dt)
    }
    function honors(): Honor[] {
      const top = (title: string, value: (u: Unit) => number, text: (v: number) => string) => {
        const u = a.toSorted((p, q) => value(q) - value(p))[0]
        return u && value(u) > 0 ? [{ title, id: u.id, value: text(value(u)) }] : []
      }
      return [
        ...top(
          'Top operator',
          (u) => u.kills,
          (v) => v + (v === 1 ? ' elimination' : ' eliminations'),
        ),
        ...top(
          flags.length ? 'Flag runner' : core ? 'Core keeper' : hill ? 'Hill leader' : 'Link runner',
          (u) => (flags.length ? u.flags : ffa ? u.hill : u.links),
          (v) =>
            flags.length
              ? v + (v === 1 ? ' flag' : ' flags')
              : Math.round(v) + (core ? ' s with the core' : hill ? ' s in control' : ' s on the relay'),
        ),
        ...top(
          'Storm caller',
          (u) => u.casts,
          (v) => v + (v === 1 ? ' Thunderstrike' : ' Thunderstrikes'),
        ),
        ...top(
          'Demolition crew',
          (u) => u.walls,
          (v) => v + (v === 1 ? ' chunk destroyed' : ' chunks destroyed'),
        ),
        ...top(
          'Longest shot',
          (u) => u.far,
          (v) => v + ' m',
        ),
      ]
    }
    // Small groups rotate through the central yards only.
    function nextZone() {
      do zone = (zone + 1) % zones.length
      while (a.length <= 8 && Math.hypot(...(zones[zone] as [number, number])) > 48)
    }
    const scores = () =>
      a
        .filter((p) => !p.bot)
        .map((u) => ({
          id: u.id,
          points: ffa
            ? Math.floor(u.hill)
            : objective === 'control'
              ? Math.floor(score[u.team]) * 100 + u.kills
              : score[u.team],
          detail:
            (!over ? '' : over.winner < 0 ? 'Draw · ' : over.winner === u.team ? 'Winner · ' : '') +
            (ffa
              ? Math.floor(u.hill) +
                (core ? ' s with the core · ' : ' s in control · ') +
                u.kills +
                ' eliminations'
              : (u.team ? 'Copper' : 'Cobalt') +
                ' · ' +
                (flags.length
                  ? score[u.team] + (score[u.team] === 1 ? ' flag · ' : ' flags · ')
                  : objective === 'control'
                    ? captures[u.team] + ' links · '
                    : '') +
                u.kills +
                ' eliminations'),
        }))
    function remove(id: string) {
      for (const m of [incoming, fatal, confirmed, eliminations, tapped, seats, wounds, trail, minds])
        m.delete(id)
      const i = a.findIndex((q) => q.id === id)
      if (i < 0) return
      const u = a.splice(i, 1)[0]
      drop(flags, u, r.time)
      release(u, false)
      if (ffa) score[u.team] = 0
      if (!u.bot) absent.set(id, u)
      if (absent.size > 40) absent.delete(absent.keys().next().value!)
    }
    function fillOpenSeats() {
      for (let n = 1; a.length < fill && n <= 10; n++) if (!find('ai' + n)) add('ai' + n, true)
    }
    return {
      rate: 2,
      join(p) {
        // Humans take priority even in a ten-player match. Retire a bot from the larger team.
        if (fill && a.length >= fill) {
          const larger = a.filter((u) => u.team === 1).length > a.length / 2 ? 1 : 0
          const bot = a.find((u) => u.bot && u.team === larger) ?? a.find((u) => u.bot)
          if (bot) remove(bot.id)
        }
        if (a.length >= 10) return
        add(p.id)
        fillOpenSeats()
      },
      leave(id) {
        remove(id)
        if (seats.size) fillOpenSeats()
      },
      action(id, m) {
        const u = find(id),
          seat = seats.get(id)
        if (!u || !seat) return
        if (m.type === 'skin' && Number.isInteger(m.n) && armor[m.n]) u.skin = m.n
        if (m.type === 'move') {
          const i = unpack(m.key)
          if (!i || i.seq <= seat.seen || i.seq > seat.seen + 5000) return
          seat.seen = i.seq
          seat.queue.push(i)
          if (seat.queue.length > backlog) seat.queue.shift()
          return
        }
        if (m.type === 'kit' && Number.isInteger(m.n) && m.n >= 0 && m.n < kits.length) {
          u.next = m.n
          // Free swap until the first shot after a spawn.
          if (u.respawn <= 0 && u.kit !== m.n && (r.time < 5 || u.protect > 0)) {
            u.kit = m.n
            u.ammo = kits[m.n].max
            u.reload = u.heat = u.charge = 0
          }
        }
        if (m.type === 'bots' && r.solo && Number.isInteger(m.n)) skill = clamp(m.n, 0, 2)
        if (u.respawn > 0) return
        if (m.type === 'reload') startReload(u)
        if (m.type === 'bomb') throwTool(u)
        if (
          m.type === 'tap' &&
          ['Space', 'ControlLeft', 'ControlRight', 'KeyC', 'Mouse0', 'KeyF', 'KeyQ', 'KeyX'].includes(m.key)
        ) {
          const set = tapped.get(id) ?? new Set<string>()
          tapped.set(id, set.add(m.key))
        }
      },
      step(dt) {
        if (over) {
          if (r.time - over.t > 7) r.end(scores())
          return
        }
        storming()
        bombStep(dt)
        moveCore(dt)
        collapse()
        while (bursts.length && bursts[0].t < r.time - 0.85) bursts.shift()
        while (feed.length && feed[0].t < r.time - 6) feed.shift()
        if (navUpdate && r.time >= navUpdate) {
          routes.clear()
          cells.clear()
          navUpdate = 0
        }
        const [x, z] = zones[zone],
          holding: number[] = Array(score.length).fill(0)
        for (const u of a) {
          if (u.respawn > 0) {
            const seat = seats.get(u.id)
            if (seat?.queue.length) u.ack = seat.queue.splice(0).at(-1)!.seq
            if ((u.respawn -= dt) <= 0) spawn(u, a.filter((v) => v.team === u.team).indexOf(u))
            continue
          }
          u.protect -= dt
          u.marked = Math.max(0, u.marked - dt)
          u.charge = Math.max(0, u.charge - dt)
          u.calm = Math.max(0, u.calm - dt)
          if (!u.calm && u.hp < 100) u.hp = Math.min(100, u.hp + dt * 22)
          const m = minds.get(u.id)
          if (m) {
            let goal = zones[zone],
              go: ReturnType<typeof flowField> | undefined
            if (core) {
              let { x, z } = core
              if (u.core) {
                // Run for the central stand with the fewest rivals around it.
                if (
                  !m.retreat ||
                  r.time > m.retreat.until ||
                  Math.hypot(m.retreat.goal[0] - u.x, m.retreat.goal[1] - u.z) < 4
                ) {
                  const threat = ([px, pz]: number[]) =>
                    Math.min(
                      ...a
                        .filter((v) => v !== u && v.respawn <= 0)
                        .map((v) => Math.hypot(v.x - px, v.z - pz)),
                      60,
                    )
                  const goal = stands
                    .filter(([px, pz]) => Math.hypot(px - u.x, pz - u.z) > 8)
                    .sort((p, q) => threat(q) - threat(p))[0]
                  m.retreat = { goal, until: r.time + 6 }
                }
                ;[x, z] = m.retreat.goal
              }
              const c = chase(x, z)
              go = c.go
              goal = u.core || !core.carrier ? c.goal : [x, z]
              if (!u.core && !core.carrier && Math.hypot(x - u.x, z - u.z) < 6) goal = [x, z]
              if (goal[0] === x && goal[1] === z && Math.hypot(x - u.x, z - u.z) < 5) go = () => ({ x, z })
            }
            if (flags.length) {
              const own = flags[u.team],
                opponent = flags[1 - u.team]
              const returning = opponent.carrier === u.id
              const defend =
                !returning && (own.carrier || own.droppedUntil) && (m.seed % 3 !== 0 || !!opponent.carrier)
              const mark = defend ? own : opponent
              // Intercept a stolen flag along its route home. When both flags
              // are gone, staying at our end creates a permanent stalemate.
              goal = returning ? bases[u.team] : bases[mark.carrier ? 1 - mark.team : mark.team]
              if (
                !returning &&
                (mark.droppedUntil || mark.carrier) &&
                field.sees(eyes(u), vector(mark.x, mark.y + 1, mark.z))
              )
                goal = [mark.x, mark.z]
            }
            const path =
              go ??
              (goal === zones[zone] || bases.includes(goal)
                ? route(goal)
                : () => ({ x: goal[0], z: goal[1] }))
            const plan = think(
              u,
              m,
              a,
              field,
              path,
              goal,
              r.time,
              dt,
              skill,
              !!flags.length || (!!core && !core.carrier),
            )
            run(u, weatherSense(u, m, plan, a, field, goal, strikes, r.time, skill), dt)
          } else control(u, dt)
          if (rail && trainTouches(u, r.time)) {
            const m = trainAt(r.time)
            hurt(u, 80, { tag: 'Freight train', from: { x: u.x - m.dir * 5, y: u.y, z: u.z }, gun: 'train' })
            if (u.vx * m.dir < 20) {
              u.vx = m.dir * 30
              u.vz = (u.z > m.z ? 1 : -1) * 9
              u.vy = 5.5
              u.carry = 0.8
              u.grounded = false
            }
          }
          if (!trail.has(u.id)) trail.set(u.id, [])
          const list = trail.get(u.id)!
          list.push({ t: r.time, x: u.x, y: u.y, z: u.z, slide: u.slide })
          if (list.length > 22) list.shift()
          if (
            (hill || objective === 'control') &&
            u.respawn <= 0 &&
            Math.hypot(u.x - x, u.z - z) < limits.radius &&
            u.y < 4.5
          ) {
            holding[u.team]++
            u.links += dt
          }
        }
        if (objective !== 'control') {
          if (hill) {
            const present = a.filter((u) => holding[u.team])
            owner = present.length > 1 ? -2 : (present[0]?.team ?? -1)
            if (owner >= 0) {
              present[0].hill += dt
              score[owner] = present[0].hill
            }
          }
          if (flags.length) playFlags(flags, a, r.time, score, (u) => event(u, 'capture', String(u.team)))
          if (!flags.length && !core && r.time >= deadline) {
            nextZone()
            deadline = r.time + (hill ? 38 : 55)
            owner = -1
          }
          const sides = ffa ? a.map((u) => u.team) : [0, 1]
          sides.sort((i, j) => score[j] - score[i])
          const lead = sides[0],
            second = sides[1]
          const tied = second !== undefined && Math.floor(score[lead]) === Math.floor(score[second])
          const won = score[lead] >= (core ? coreGoal : hill ? 45 : flags.length ? 3 : Infinity)
          if (r.time >= limits.time && tied && r.time < limits.time + limits.extra) extra = true
          else if (won || r.time >= limits.time)
            over = { t: r.time, winner: tied || lead === undefined ? -1 : lead, honors: honors() }
          return
        }
        owner = holding[0] && holding[1] ? -2 : holding[0] ? 0 : holding[1] ? 1 : -1
        if (owner >= 0) {
          score[owner] += dt
          signal = clamp(
            signal + (owner ? 1 : -1) * dt * (1 + (holding[owner] - 1) * 0.15),
            -limits.hold,
            limits.hold,
          )
        }
        if (Math.abs(signal) >= limits.hold || r.time >= deadline) {
          if (owner >= 0 && Math.abs(signal) >= limits.hold) {
            captures[owner]++
            score[owner] += 10
            event(vector(x, 1, z), 'capture', String(owner))
          }
          nextZone()
          owner = -1
          signal = 0
          deadline = r.time + 32
        }
        const close = Math.abs(score[0] - score[1]) <= 6
        if (r.time >= limits.time && close && r.time < limits.time + limits.extra) extra = true
        else if (r.time >= limits.time || Math.max(...score) >= limits.score) {
          const winner = Math.abs(score[0] - score[1]) < 0.5 ? -1 : score[0] > score[1] ? 0 : 1
          over = { t: r.time, winner, honors: honors() }
        }
      },
      view(id) {
        if (field.broken !== seenBroken) {
          ruin = field.encode()
          seenBroken = field.broken
        }
        return {
          a,
          objective,
          flags,
          core,
          strikes,
          seed,
          incoming: incoming.get(id)?.at(-1),
          bearings: incoming.get(id)?.filter((e) => r.time - e.t < 1),
          fatal: fatal.get(id),
          confirmed: confirmed.get(id),
          elimination: eliminations.get(id),
          t: r.time,
          owner,
          score,
          zone,
          signal,
          deadline,
          captures,
          bombs,
          bursts,
          feed,
          ruin,
          broken: field.broken,
          skill,
          extra,
          over,
        }
      },
      scores,
    }
  })
