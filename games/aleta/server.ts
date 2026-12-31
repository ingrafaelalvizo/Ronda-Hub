import type { GameContext } from '../../packages/game-sdk'
import { match, clamp, distance, gap, num } from '../common/net'
import { Brain, skill, type Tide } from './bots'
import {
  bloomTime,
  bolts,
  calls,
  crates,
  eventAt,
  exit,
  gale,
  inKelp,
  jellies,
  jelly,
  noiseRange,
  practiceCount,
  radius,
  rocks,
  shoal,
  shoals,
  supplies,
  whale,
  whaleTime,
  type Beacon,
  type Cache,
  type Point,
  type Swimmer,
} from './lagoon'
import { flying, girth, Nav, swim, wane, type Stroke } from './swim'

type Input = Stroke & { seq: number }
type Crate = Point & { id: number; by: string; back: number }
export type Shot = { kind: string; x: number; z: number; who?: string; n?: number; tx?: number; tz?: number }

function create(id: string, i: number, shark = false, bot = false): Swimmer {
  return {
    id,
    shark,
    bot,
    paint: i,
    x: shark ? 43 : -48 - (i % 3) * 2,
    z: shark ? -39 : 36 + Math.floor(i / 3) * 3,
    dir: shark ? -0.77 : 1.57,
    raft: 0,
    skill: 0,
    tired: 0,
    health: 3,
    rescue: 0,
    bleed: 0,
    lost: false,
    safe: false,
    vibe: 0,
    working: -1,
    score: 0,
    charge: 0,
    stun: 0,
    guard: 0,
    dive: 0,
    pulse: 0,
    bite: 0,
    scan: 0,
    cooldownBite: 0,
    cooldown: 0,
    emerge: 0,
    silent: false,
    vx: 0,
    vz: 0,
    boost: 0,
    fx: '',
    until: 0,
    air: 1,
    sprint: false,
    loud: 0,
    hid: false,
    part: -1,
    ring: 0,
    zone: 0,
    wait: 0.9,
    leap: 0,
    slam: 0,
    slow: 0,
    sting: 0,
    blind: 0,
    marked: 0,
    drag: 0,
    nip: 0,
    wind: false,
    snack: 0,
    pace: 1,
    ack: 0,
  }
}
const active = (p: Swimmer) => !p.lost && !p.safe
const idle: Stroke = { x: 0, z: 0, quiet: false, sprint: false }
// Two decimals keep snapshots small. Actors stay live objects, so tests can place them.
const spot = (p: Point) => ({ x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 })

export default (ctx: GameContext) =>
  match(ctx, (r) => {
    const wreck = ctx.options.arena === 'wreck',
      a: Swimmer[] = [],
      sea = rocks(wreck),
      level = skill[ctx.options.bots as keyof typeof skill] ?? skill.normal
    // Difficulty applies to the opponents. Bot teammates keep a normal level.
    const crewLevel = r.solo && ctx.options.training === 'shark' ? level : skill.normal
    const spots: Beacon[] = calls.map(([x, z]) => ({ x, z, done: 0 }))
    const caches: Cache[] = supplies.map(([x, z], i) => ({ x, z, kind: i % 2 ? 'med' : 'power', ready: 0 }))
    const parts: Crate[] = crates(wreck).map(([x, z], id) => ({ x, z, id, by: '', back: 0 }))
    const noise: (Point & { until: number; duck?: boolean })[] = []
    const brains = new Map<string, Brain>(),
      strokes = new Map<string, Input[]>(),
      held = new Map<string, { at: number; input: Input; credit: number }>()
    const spooked = Array.from({ length: shoals }, () => 0)
    const snacks: Point[] = []
    let ready = false,
      boat = 0,
      goal = 3,
      navs: { shark: Nav; diver: Nav } | undefined
    const crew = () => a.filter((q) => !q.shark)
    const live = () => crew().filter(active)
    const shark = () => a.find((q) => q.shark)
    const count = () => spots.filter((b) => b.done === 1).length
    const singing = () => r.time > eventAt.whale && r.time < eventAt.whale + whaleTime
    const lit = () => bolts(boat).some((t) => r.time >= t && r.time < t + 1)
    const scores = () =>
      a
        .filter((q) => !q.bot)
        .map((p) => ({
          id: p.id,
          points: p.score + (p.shark ? (!crew().some((q) => q.safe) ? 450 : 0) : p.safe ? 440 : 0),
          detail: p.shark
            ? 'Shark · ' + crew().filter((q) => q.lost).length + ' caught'
            : (p.safe ? 'Aboard the lifeboat' : p.lost ? 'Caught' : 'Out of time') +
              ' · ' +
              count() +
              ' beacons',
        }))
    function bot(id: string, i: number, hunter: boolean) {
      const p = create(id, i, hunter, true)
      p.pace = hunter ? level.shark : crewLevel.diver
      brains.set(id, new Brain())
      a.push(p)
    }
    function init() {
      ready = true
      if (r.solo) {
        if (r.options.training === 'shark') {
          Object.assign(a[0], create(a[0].id, 0, true))
          for (let i = 0; i < practiceCount; i++) bot('bot-' + i, i + 1, false)
        } else bot('ai', 1, true)
      } else {
        const saved = ctx.load() as Record<string, unknown> | null | undefined
        const index =
          ctx.options.mode === 'host'
            ? Math.max(
                0,
                a.findIndex((p) => p.id === ctx.ownerId),
              )
            : Math.abs(Math.round(num(saved?.turn, 0, 1e6))) % a.length
        Object.assign(a[index], create(a[index].id, index, true))
        if (ctx.options.mode === 'rotate') {
          const odd = saved && typeof saved === 'object' && !('turn' in saved)
          const legacy = odd ? saved : saved?.legacy
          ctx.save({ turn: index + 1, ...(legacy ? { legacy } : {}) })
        }
      }
      const mates = r.options.mates === 'two' ? 2 : r.options.mates === 'four' ? 4 : 0
      if (r.options.training !== 'shark' || !r.solo)
        for (let i = 0; i < mates; i++) bot('mate-' + i, a.length, false)
      goal = crew().length > 1 ? Math.min(6, 3 + Math.floor(crew().length / 2)) : r.solo ? 4 : 5
    }
    // One-shot effects go only to players who are close enough to notice them.
    function say(kind: string, at: Point, more: Partial<Shot> = {}, range = 34) {
      for (const p of a)
        if (!p.bot && (more.who === p.id || distance(p, at) < range))
          ctx.emit({ type: 'fx', kind, ...spot(at), ...more }, p.id)
    }
    const signal = (p: Swimmer, text: string) => {
      p.fx = text
      p.until = r.time + 1.68
    }
    const ping = (p: Point, seconds: number) => {
      if (noise.length < 24) noise.push({ x: p.x, z: p.z, until: r.time + seconds })
    }
    const drop = (p: Swimmer) => {
      const c = parts[p.part]
      if (c) Object.assign(c, { x: p.x, z: p.z, by: '' })
      p.part = -1
    }
    function gull(p: Swimmer, key: string) {
      const q = shark()
      if (key === 'Space' && !p.skill) {
        p.skill = 8
        say('squawk', p, { who: p.id })
        if (q && distance(p, q) < 24 && !q.dive) {
          q.marked = 4
          p.score += 10
          signal(p, 'Shark spotted for the crew! +10')
          signal(q, 'A gull gave you away')
        } else signal(p, 'Squawk!')
      }
      if (key === 'KeyQ' && !p.charge) {
        p.charge = 9
        const hit = !!q && !q.dive && !q.stun && distance(p, q) < 4.5
        say('splat', hit ? q : p, { who: p.id, n: Number(hit) })
        if (hit) {
          q.blind = 2.8
          q.slow = 1.6
          p.score += 25
          signal(p, 'Direct hit! +25')
          signal(q, 'Splat! Gull bomb')
        } else signal(p, 'Missed')
      }
    }
    function check(p: Swimmer, seen: number) {
      const c = spots[p.working],
        at = Math.abs(seen - p.ring) < 0.2 ? seen : p.ring
      const d = at - p.zone
      p.ring = 0
      p.wait = 1.1
      if (d >= -0.01 && d <= 0.17) {
        const great = d < 0.055
        c.done = Math.min(0.999, c.done + (great ? 0.16 : 0.1))
        p.score += great ? 15 : 8
        say('tick', c, { who: p.id, n: Number(great) })
        signal(p, great ? 'Perfect!' : 'Good')
      } else {
        c.done = Math.max(0, c.done - 0.08)
        ping(c, 3)
        say('sparks', c, { who: p.id })
        signal(p, 'Clang! That was loud')
      }
    }
    function ability(p: Swimmer, key: string, n = 0) {
      if (r.time < 3) return
      if (flying(p)) return gull(p, key)
      if (p.bleed || p.stun) return
      if (key === 'Space' && p.ring > 0 && p.working >= 0) return check(p, n)
      if (key === 'Space' && p.shark && p.dive) {
        // Breach: leap out of the water and slam down.
        p.dive = p.emerge = p.tired = 0
        p.leap = 0.85
        p.skill = 4.1
        say('breach', p, { who: p.id })
        return signal(p, 'Breach!')
      }
      if (key === 'Space' && !p.skill && !p.leap) {
        if (p.shark) {
          p.tired = 0.65
          p.skill = boat ? 3 : 4.1
          p.bite = 0.74
          say('charge', p, { who: p.id })
          signal(p, 'Charge!')
        } else {
          if (noise.length < 24) noise.push({ x: p.x, z: p.z, until: r.time + 4.85, duck: true })
          p.skill = 9
          say('decoy', p, { who: p.id })
          signal(p, 'Squeaky duck away')
        }
      }
      if (key === 'KeyQ' && !p.charge) {
        if (p.shark) {
          if (p.tired || p.leap) return
          p.dive = 3.2
          p.charge = 12
          p.emerge = 3.73
          p.bite = 0
          say('dive', p, { who: p.id })
          signal(p, 'Underwater · stun proof')
        } else {
          p.charge = 16
          p.pulse = 0.7
          const q = shark(),
            d = q ? distance(p, q) : 99,
            near = !!q && d <= radius
          if (near) p.dir = Math.atan2(q.x - p.x, q.z - p.z)
          const end = near ? q : { x: p.x + Math.sin(p.dir) * radius, z: p.z + Math.cos(p.dir) * radius }
          const hit = near && !q.dive && !q.guard
          say('harpoon', p, { who: p.id, tx: end.x, tz: end.z, n: Number(hit) })
          if (hit) {
            // Holding the shot until the shark commits gives a much longer stun.
            const brave = q.tired > 0 || q.bite > 0 || q.leap > 0
            q.stun = brave ? 3.6 : 2.3
            q.tired = q.bite = q.leap = q.slam = q.vx = q.vz = 0
            q.guard = 9
            p.score += brave ? 60 : 35
            say('stun', q, { who: q.id, n: Number(brave) })
            signal(p, brave ? 'Perfect timing! +60' : 'Shark stunned! +35')
            signal(q, 'Stunned by a diver')
          } else signal(p, near ? 'Shark resisted' : 'Harpoon missed')
        }
      }
      if (key === 'KeyF') {
        if (p.shark && !p.cooldown) {
          p.scan = 3.2
          p.cooldown = 14
          say('sonar', p, { who: p.id })
          for (const q of live())
            if (!q.bot && distance(p, q) >= 34) ctx.emit({ type: 'fx', kind: 'sonar', ...spot(q) }, q.id)
          signal(p, 'Sonar · follow the marks')
        } else if (!p.shark && !p.tired) {
          p.raft = 5
          p.tired = 19
          say('raft', p, { who: p.id })
          signal(p, 'Raft · absorbs a hit')
        }
      }
      if (key === 'KeyE' && p.shark && !p.emerge && !p.cooldownBite && !p.leap) {
        p.bite = 0.39
        p.cooldownBite = 1.07
        say('snap', p, { who: p.id })
        const i = noise.findIndex((c) => c.duck && distance(c, p) < 3.4)
        if (i >= 0) {
          say('duck', noise[i], { who: p.id })
          noise.splice(i, 1)
          p.slow = 1.3
          signal(p, 'That was a rubber duck')
        }
      }
      if (key === 'KeyE' && !p.shark && !p.raft) {
        if (live().some((q) => q.bleed && distance(q, p) < 3.2)) return
        if (!boat && spots.some((c) => c.done < 1 && distance(c, p) < 3.3)) return
        if (p.part >= 0) {
          drop(p)
          return say('drop', p, { who: p.id })
        }
        const c = parts.find((c) => !c.by && c.back <= r.time && distance(c, p) < 2.8)
        if (!c || boat) return
        c.by = p.id
        p.part = c.id
        say('pick', p, { who: p.id })
        signal(p, 'Battery · take it to a beacon')
      }
    }
    function finishRescue(p: Swimmer) {
      p.health = 1
      p.rescue = 3
      p.bleed = 0
      p.boost = 1.6
      p.air = 1
      say('saved', p, { who: p.id })
      signal(p, 'Back in action')
    }
    function help(p: Swimmer, dt: number) {
      const down = live().find((q) => q !== p && q.bleed && distance(q, p) < 3.2)
      if (down) {
        // Tow the friend while reviving. Working on a raft is faster.
        down.rescue += dt * (p.raft ? 1.8 : 1)
        p.drag = 0.12
        const d = distance(down, p)
        if (d > 1.9) {
          down.x += ((p.x - down.x) / d) * (d - 1.9)
          down.z += ((p.z - down.z) / d) * (d - 1.9)
        }
        if (down.rescue >= 1.22) {
          finishRescue(down)
          p.score += 55
          signal(p, 'Diver saved! +55')
        }
        return
      }
      if (boat) return
      const i = spots.findIndex((c) => c.done < 1 && distance(c, p) < 3.3)
      if (i < 0) return
      const c = spots[i]
      p.working = i
      if (p.part >= 0) {
        const crate = parts[p.part]
        const next = crates(wreck)[Math.floor(Math.random() * parts.length)]
        Object.assign(crate, { x: next[0], z: next[1], by: '', back: r.time + 22 })
        p.part = -1
        p.score += 40
        c.done += 0.5
        say('deliver', c, { who: p.id })
        signal(p, 'Battery fitted! +40')
      }
      c.done = Math.min(
        1,
        c.done + dt / (crew().length > 1 ? Math.min(30, 8 + crew().length * 3) : r.solo ? 6.5 : 2.8),
      )
      p.vibe = 0.6
      p.loud = Math.max(p.loud, 0.7)
      if (!p.bot) {
        if (p.ring) {
          p.ring += dt / 1.15
          if (p.ring >= 1) {
            p.ring = 0
            p.wait = 0.9
          }
        } else if ((p.wait -= dt) <= 0) {
          p.ring = 0.001
          p.zone = 0.42 + Math.random() * 0.36
        }
      }
      if (c.done === 1) {
        p.score += 90
        p.ring = 0
        signal(p, 'Beacon online! +90')
        say('done', c, { who: p.id }, 200)
        if (count() >= goal) {
          boat = r.time
          const q = shark()
          if (q) signal(q, 'Frenzy! Stop the boat')
          for (const p of a) if (p.part >= 0) drop(p)
          say('boat', exit, {}, 400)
        }
      }
    }
    // Inputs carry a sequence number, so the client can predict its own swimmer and replay.
    function stroke(p: Swimmer): Stroke {
      const h = held.get(p.id),
        list = strokes.get(p.id)
      if (h && list?.length && h.credit >= 1) {
        h.input = list.shift()!
        h.credit--
        h.at = r.time
        p.ack = h.input.seq
        return h.input
      }
      if (h && r.time - h.at < 0.25) return h.input
      const pad = r.pad(p.id),
        on = (...k: string[]) => k.some((q) => pad.keys.includes(q))
      return { x: pad.x, z: -pad.y, quiet: on('ShiftLeft', 'ShiftRight'), sprint: on('KeyC', 'Mouse2') }
    }
    function move(p: Swimmer, dt: number, tide: Omit<Tide, 'nav' | 'level'>) {
      const h = held.get(p.id)
      if (h) h.credit = Math.min(8, h.credit + 1)
      const moves = [
        !p.bot
          ? stroke(p)
          : flying(p)
            ? idle
            : brains
                .get(p.id)!
                .think(
                  p,
                  { ...tide, level: p.shark ? level : crewLevel, nav: p.shark ? navs!.shark : navs!.diver },
                  dt,
                ),
      ]
      if ((strokes.get(p.id)?.length ?? 0) > 5 && h && h.credit >= 1) moves.push(stroke(p))
      const leaping = p.leap > 0 && p.leap - dt <= 0
      if (leaping) {
        p.slam = 0.2
        p.slow = 1.5
        p.cooldownBite = 1
        say('slam', p, { who: p.id }, 60)
      }
      for (const o of moves) {
        const event = swim(p, o, dt, sea)
        if (event === 'crash') {
          say('crash', p, { who: p.id }, 60)
          signal(p, 'Reef impact')
          const lure = near(p, live())
          if (lure && distance(lure, p) < 12) {
            lure.score += 30
            signal(lure, 'Lured it into the reef! +30')
          }
        } else if (event === 'jet') {
          say('jet', p, { who: p.id })
          signal(p, 'Jet stream · speed boost')
        }
      }
      if (flying(p) || p.stun || p.bleed) return
      const pace = Math.hypot(p.vx, p.vz)
      p.hid = !p.shark && !p.raft && inKelp(p) && pace < 5.4
      p.loud = p.raft ? 1 : p.sprint ? 1 : p.silent || pace < 2 ? 0 : 0.45
      if (p.loud) p.vibe = 0.5
      else if (p.silent) p.vibe = 0
    }
    const near = (p: Point, list: Swimmer[]) =>
      list.reduce<Swimmer | undefined>((m, q) => (!m || distance(q, p) < distance(m, p) ? q : m), undefined)
    function wildlife(p: Swimmer) {
      const bloom = r.time - eventAt.jelly
      if (bloom > 0 && bloom < bloomTime && !p.sting && !p.dive && !p.leap)
        for (let i = 0; i < jellies; i++) {
          if (distance(jelly(i, bloom), p) > (p.shark ? 2.3 : 1.7)) continue
          p.sting = 3
          p.slow = 1.5
          p.tired = p.shark ? 0 : p.tired
          if (!p.shark) ping(p, 1.6)
          say('sting', p, { who: p.id })
          signal(p, p.shark ? 'Stung!' : 'Ouch! Stung')
          break
        }
      if (singing()) {
        const age = r.time - eventAt.whale,
          w = whale(age)
        for (const k of [-5, -1.5, 2, 5]) {
          const x = w.x + Math.sin(w.dir) * k,
            z = w.z + Math.cos(w.dir) * k,
            d = Math.hypot(p.x - x, p.z - z) || 0.01,
            size = 2.3 + girth(p.shark)
          if (d < size && !p.leap && !p.dive) {
            p.x = x + ((p.x - x) / d) * size
            p.z = z + ((p.z - z) / d) * size
          } else if (d < 8 && p.boost < 0.3) p.boost = 0.3
        }
      }
      const pace = Math.hypot(p.vx, p.vz)
      if (p.silent || pace < 3) return
      for (let i = 0; i < shoals; i++)
        if (spooked[i] < r.time && distance(shoal(i, r.time), p) < 4.6) spooked[i] = r.time + 3.2
    }
    function helper(p: Swimmer) {
      if (p.bot || !p.lost || p.wind || boat) return
      while (snacks.length < 4) snacks.push({ x: (Math.random() - 0.5) * 100, z: (Math.random() - 0.5) * 84 })
      const i = snacks.findIndex((s) => distance(s, p) < 2.4)
      if (i < 0) return
      say('fish', snacks[i], { who: p.id })
      snacks.splice(i, 1)
      if (++p.snack < 3) return signal(p, 3 - p.snack + ' more to come back')
      const q = shark()
      const home = [
        [-50, 38],
        [50, 40],
        [-52, -44],
        [8, 45],
      ].sort(
        (m, n) =>
          Math.hypot(n[0] - (q?.x ?? 0), n[1] - (q?.z ?? 0)) -
          Math.hypot(m[0] - (q?.x ?? 0), m[1] - (q?.z ?? 0)),
      )[0]
      Object.assign(p, create(p.id, p.paint), {
        x: home[0],
        z: home[1],
        score: p.score,
        health: 2,
        rescue: 4,
        wind: true,
        ack: p.ack,
      })
      say('saved', p, { who: p.id })
      signal(p, 'Back in the water!')
    }
    return {
      join(p, i) {
        // Late arrivals after the start replace nobody: they fly as gulls and can earn a body.
        const q = create(p.id, i)
        if (ready) q.lost = true
        a.push(q)
      },
      leave(id) {
        const i = a.findIndex((q) => q.id === id)
        if (i < 0) return
        const [p] = a.splice(i, 1)
        strokes.delete(id)
        held.delete(id)
        if (p.part >= 0) drop(p)
        if (p.shark && a.some((q) => !q.bot)) bot('ai', 0, true)
      },
      action(id, data) {
        const p = a.find((q) => q.id === id)
        if (!p) return
        if (data.type === 'key') ability(p, data.key, data.n)
        if (data.type === 'swim') {
          const list = strokes.get(id) ?? []
          strokes.set(id, list)
          const input = {
            seq: data.n + 10000,
            x: clamp(data.x, -1, 1),
            z: clamp(data.z, -1, 1),
            quiet: data.key.includes('q'),
            sprint: data.key.includes('s'),
          }
          if (!held.has(id)) held.set(id, { at: -9, input, credit: 4 })
          list.push(input)
          if (list.length > 14) list.shift()
        }
      },
      step(dt) {
        if (!a.some((q) => !q.bot)) return
        if (!ready) init()
        if (r.time < 3) return
        navs ??= { shark: new Nav(sea, 1.7), diver: new Nav(sea, 1.05) }
        for (let i = noise.length - 1; i >= 0; i--) if (noise[i].until < r.time) noise.splice(i, 1)
        const q = shark()
        const tide: Omit<Tide, 'nav' | 'level'> = {
          time: r.time,
          boat,
          all: a,
          spots,
          caches,
          decoys: noise,
          use: (p: Swimmer, key: string) => ability(p, key),
        }
        for (const p of [...a]) {
          const busy = p.working
          p.working = -1
          wane(p, dt)
          if (p.bleed) {
            // `wane` leaves bleed alone: it only runs down here.
            p.bleed = Math.max(0, p.bleed - dt)
            const alone = !live().some((q) => !q.bleed)
            if (alone && !p.wind && !p.bot && r.pad(p.id).keys.includes('KeyE')) {
              p.rescue += dt * 0.4
              if (p.rescue >= 1.22) {
                p.wind = true
                finishRescue(p)
              }
            }
            if (!p.bleed && p.health <= 0) {
              p.lost = true
              p.skill = p.charge = p.tired = 0
              if (q) {
                q.score += 160
                signal(q, 'Caught a diver! +160')
              }
              say('caught', p, { who: p.id }, 200)
            }
            continue
          }
          if (active(p)) p.rescue = Math.max(0, p.rescue - dt)
          move(p, dt, tide)
          if (active(p)) wildlife(p)
          else helper(p)
          p.working = busy
        }
        if (q && r.pad(q.id).keys.includes('KeyE')) ability(q, 'KeyE')
        for (const p of live()) {
          if (boat && distance(p, exit) < 4.45) {
            p.safe = true
            p.bleed = 0
            p.skill = p.charge = 0
            say('aboard', p, { who: p.id }, 200)
            signal(p, 'Safe aboard!')
            continue
          }
          if (q && !q.stun && !q.emerge && (q.bite > 0 || q.slam > 0)) {
            const d = distance(q, p),
              facing = Math.abs(gap(Math.atan2(p.x - q.x, p.z - q.z), q.dir))
            const hit = q.slam > 0 ? d < 5.2 : d < 4.2 && (d < 1.94 || facing < 1.26)
            if (hit && p.bleed && !p.nip) {
              p.bleed = Math.max(0.05, p.bleed - 5)
              p.nip = 1.5
              say('bite', p, { who: p.id })
            } else if (hit && !p.bleed && !p.rescue) {
              if (p.raft) {
                p.raft = 0
                say('pop', p, { who: p.id })
                signal(p, 'Raft lost!')
              } else {
                p.health--
                say('bite', p, { who: p.id })
                signal(p, 'Bitten · swim away!')
              }
              if (p.part >= 0) drop(p)
              p.rescue = 3.15
              p.boost = Math.max(p.boost, 1.1)
              p.ring = 0
              q.score += 45
              q.slow = Math.max(q.slow, 1.2)
              signal(q, 'Bite! +45')
              if (p.health <= 0) {
                const others = live().some((o) => o !== p && !o.bleed)
                p.bleed = others ? 13 : !p.wind && !p.bot ? 9 : 0.12
                p.rescue = 0
                p.nip = 1.5
                p.working = -1
                say('down', p, { who: p.id }, 200)
                continue
              }
            }
          }
          if (p.bleed) continue
          for (const c of caches) {
            if (c.ready > r.time || distance(c, p) > 1.78) continue
            if (c.kind === 'med' && p.health < 3) {
              p.health++
              signal(p, 'First aid · +1 heart')
            } else if (c.kind === 'power' && (p.charge || p.skill || p.tired)) {
              p.charge = p.skill = p.tired = 0
              p.air = 1
              signal(p, 'Tools recharged')
            } else continue
            c.ready = r.time + 29
            say('supply', c, { who: p.id })
          }
          p.working = -1
          if (p.bot || r.pad(p.id).keys.includes('KeyE')) help(p, dt)
          if (p.working < 0) {
            p.ring = 0
            p.wait = Math.max(p.wait, 0.5)
          }
        }
        if (!live().length || r.time >= 180 || (boat && r.time - boat >= 38)) r.end(scores())
      },
      view(id) {
        const me = a.find((p) => p.id === id),
          hunter = shark(),
          range = noiseRange - (gale(r.time, boat) > 0.5 ? 2 : 0)
        const seen = (q: Swimmer) => {
          if (!me || (q.bot && !active(q))) return false
          if (q === me || q.shark === me.shark) return true
          const d = distance(me, q)
          if (!active(q)) return d < 26
          if (!active(me)) return d < 26 && !(q.dive && d > 8)
          if (q.shark && q.marked) return true
          if (me.shark && me.blind) return d < 4.7
          return d < (q.dive || q.hid ? 4.7 : range)
        }
        const flash = lit(),
          song = singing()
        const at = (p: Point, step: number) => ({
          x: Math.round(p.x / step) * step,
          z: Math.round(p.z / step) * step,
        })
        const signals = me?.shark
          ? [
              ...noise.map((n) => ({ x: n.x, z: n.z })),
              ...live()
                .filter((p) => !seen(p))
                .flatMap((p) => {
                  if (me.scan || flash) return [at(p, 2)]
                  if (song || p.silent || !p.vibe || distance(p, me) > 14 + p.loud * 74) return []
                  return [{ ...at(p, 8), r: p.loud }]
                }),
            ]
          : [
              ...noise.map((n) => ({ x: n.x, z: n.z })),
              ...(flash && hunter && !seen(hunter) ? [at(hunter, 2)] : []),
            ]
        const d = me && hunter && !me.shark && active(me) ? distance(me, hunter) : 99
        return {
          a: a.filter(seen),
          spots,
          noise: signals,
          ducks: noise.filter((n) => n.duck && (!me?.shark || distance(n, me) < range)).map(spot),
          t: r.time,
          boat,
          goal,
          caches: caches.filter((q) => q.ready <= r.time),
          parts: parts.filter((c) => !c.by && c.back <= r.time).map((c) => ({ id: c.id, ...spot(c) })),
          snacks: me && me.lost && !me.wind && !boat ? snacks : [],
          spook: spooked.flatMap((t, i) => (t > r.time ? [i] : [])),
          // Air bubbles betray a diving shark, roughly.
          bubbles: hunter?.dive && d < 15 ? [at(hunter, 1.5)] : [],
          fear: Math.round(clamp(1 - d / 32, 0, 1) * (hunter?.dive ? 0.5 : hunter?.stun ? 0.3 : 1) * 20) / 20,
          shark: me?.shark,
          catches: crew().filter((q) => q.lost).length,
          aboard: crew().filter((q) => q.safe).length,
          total: crew().length,
          scan: !!hunter?.scan,
        }
      },
      scores,
    }
  })
