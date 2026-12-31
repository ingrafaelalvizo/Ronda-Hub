import type { GameContext, Score } from '../../packages/game-sdk'
import { clamp, gap, match } from '../common/net'
import { activate, crates, distance, launchPads } from './pickups'
import { garage, tuneOf } from './cars'
import { cityBot, coastBot, mind, names, type Mind } from './bots'
import { coastCans, coastStep, track, gridSlot, type Driver } from './course'
import {
  calm,
  cityCans,
  cityStep,
  cityWall,
  drafting,
  encounter,
  gates,
  inCut,
  restore,
  shove,
  startMetro,
  streetTraffic,
  type Input,
} from './metro'
type Ghost = { best: number; frames: number[][] }
type Wreck = {
  i: number
  x: number
  z: number
  yaw: number
  vx: number
  vz: number
  spin: number
  until: number
}
export type Award = { id: string; name: string; title: string; value: string }
export type RaceView = {
  a: Driver[]
  phase: 'garage' | 'grid' | 'race' | 'podium'
  t: number // race clock, negative during the countdown
  now: number // simulation clock that drives the traffic
  left: number // seconds until the phase changes
  ack: number
  ghost?: number[]
  record: number
  wrecks: Wreck[]
  taken: number[]
  order: string[]
  awards: Award[]
  slow: boolean
}
type Extra = {
  queue: { seq: number; input: Input }[]
  held?: Input
  ack: number
  heard: number
  mind?: Mind
  pressed: number // when the throttle went down before the start
  hitBy: string
  hitAt: number
  trace: number[][]
  useAt: number
  boxExpiry: Map<number, number>
}
const idle: Input = { steer: 0, gas: 0, hand: false, nitro: false }
const round = (v: number) => Math.round(v * 1000) / 1000
const fill = 6
export default (ctx: GameContext) =>
  match(ctx, (r) => {
    const { arena } = r.options,
      city = arena === 'city',
      course = city ? undefined : track(arena),
      boxes = course && !r.solo && r.options.pickups !== 'off' ? crates(course) : [],
      pads = course ? launchPads(course) : [],
      live = city && r.options.traffic === 'live',
      sectors = city ? gates.length : 8,
      laps = Number(r.options.laps),
      total = laps * sectors,
      cans = course ? coastCans(course) : cityCans
    const a: Driver[] = [],
      extra = new Map<string, Extra>(),
      builds = new Map<string, number[]>(),
      wrecks: Wreck[] = [],
      taken = new Map<number, number>()
    const stored: unknown = ctx.load(),
      known = !!stored && typeof stored === 'object' && !Array.isArray(stored)
    const save: Record<string, unknown> = known
      ? { ...(stored as object) }
      : stored == null
        ? {}
        : { legacy: stored }
    // Coast records from the older, shorter courses stay in the file under their own names.
    const slot = city ? (live ? 'cityTraffic' : 'city') : arena + 'Road'
    const old = save[slot] as Ghost | undefined,
      valid =
        !!old &&
        Number.isFinite(old.best) &&
        Array.isArray(old.frames) &&
        old.frames.every((f) => Array.isArray(f) && f.length >= 2 && f.every(Number.isFinite))
    let ghost: Ghost = valid ? old : { best: 0, frames: [] }
    let phase: RaceView['phase'] = r.solo ? 'grid' : 'garage',
      until = r.solo ? 4 : 20,
      start = r.solo ? 4 : Infinity,
      winner = 0,
      joined = 0,
      slowUntil = 0,
      photo = false,
      awards: Award[] = []
    const tell = (kind: string, id = '', by = '', n = 0) =>
      ctx.emit({ type: 'race', kind, id, by, n: round(n) })
    const people = () => a.filter((j) => !j.bot)
    const reset = (j: Driver) => {
      if (course) {
        const s = Math.max(-9, -j.z)
        calm(j)
        Object.assign(j, { x: 0, z: -s, yaw: 0 })
      } else restore(j)
    }
    const spawn = (id: string, bot = '', i = 0): Driver => {
      const j: Driver = {
        ...startMetro(i),
        id,
        bot,
        pos: 0,
        speed: 0,
        turn: 0,
        boost: 34,
        item: '',
        crates: 0,
        custom: builds.has(id),
        build: builds.get(id) ?? [],
        drift: 0,
        lap: 0,
        cp: 0,
        last: start,
        best: 0,
        finish: 0,
        place: 0,
        car: 0,
        lapTime: 0,
        turbo: false,
        ready: false,
        topSpeed: 0,
        takedowns: 0,
        bestChain: 0,
        away: false,
      }
      extra.set(id, {
        queue: [],
        ack: 0,
        heard: -9,
        pressed: 0,
        hitBy: '',
        hitAt: -9,
        trace: [],
        useAt: Infinity,
        boxExpiry: new Map(),
        ...(bot ? { mind: mind(i) } : {}),
      })
      return j
    }
    // Computer drivers fill the front rows. Friends start behind them.
    const lineUp = () => {
      if (!r.solo) {
        const want = Math.max(0, fill - people().length)
        while (a.filter((j) => j.bot).length > want) {
          const i = a.findLastIndex((j) => j.bot)
          extra.delete(a[i].id)
          a.splice(i, 1)
        }
        for (let i = 0; a.filter((j) => j.bot).length < want; i++) {
          if (a.some((j) => j.id === 'bot-' + i)) continue
          const j = spawn('bot-' + i, names[i], i)
          j.car = [1, 5, 2, 4, 6, 0, 1][i]
          a.push(j)
        }
      }
      if (phase === 'garage' || phase === 'grid')
        [...a.filter((j) => j.bot), ...people()].forEach((j, i) => {
          Object.assign(j, course ? gridSlot(i) : { x: startMetro(i).x, z: startMetro(i).z, yaw: 0 })
        })
    }
    const ranking = () =>
      [...a].sort(
        (p, q) => (p.finish || 1e6) - (q.finish || 1e6) || q.pos - p.pos || p.id.localeCompare(q.id),
      )
    const scores = (): Score[] =>
      a
        .filter((j) => !j.bot)
        .map((j) => ({
          id: j.id,
          points: j.finish ? 1000000 - Math.round(j.finish * 100) : Math.max(0, Math.floor(j.pos)),
          detail:
            (j.finish ? j.finish.toFixed(2) + ' s' : 'Lap ' + Math.min(laps, j.lap + 1)) +
            (j.best ? ' · Best ' + j.best.toFixed(2) + ' s' : '') +
            (j.takedowns ? ' · ' + j.takedowns + (j.takedowns > 1 ? ' takedowns' : ' takedown') : ''),
        }))
    const nameOf = (j: Driver) => j.bot || ctx.players().find((p) => p.id === j.id)?.name || 'Driver'
    const podium = () => {
      phase = 'podium'
      for (const j of a) j.ready = false
      until = r.time + 13
      const best = (title: string, of: (j: Driver) => number, show: (v: number) => string) => {
        const [j] = [...a].sort((p, q) => of(q) - of(p))
        if (j && of(j) > 0) awards.push({ id: j.id, name: nameOf(j), title, value: show(of(j)) })
      }
      awards = []
      best(
        'Fastest lap',
        (j) => (j.best ? 1000 - j.best : 0),
        (v) => (1000 - v).toFixed(2) + ' s',
      )
      best(
        'Top speed',
        (j) => j.topSpeed * 3.6,
        (v) => Math.round(v) + ' km/h',
      )
      best(
        'Drift king',
        (j) => j.driftScore,
        (v) => Math.round(v) + ' pts',
      )
      best(
        'Best chain',
        (j) => j.bestChain,
        (v) => Math.round(v) + ' pts',
      )
      best('Takedowns', (j) => j.takedowns, String)
      best('Crate collector', (j) => j.crates, String)
      best('Close calls', (j) => j.closePasses, String)
      tell('podium')
    }
    const wreck = (j: Driver, e: Extra) => {
      j.wreck = 1.5
      j.spin = (j.spin < 0 ? -1 : 1) * 7
      j.slide = 0
      j.turbo = false
      j.pot = j.chain = j.chainTime = 0
      const by = a.find((v) => v.id === e.hitBy && r.time - e.hitAt < 1.8)
      if (by) {
        by.takedowns++
        by.boost = clamp(by.boost + 45, 0, 100)
        by.pot += 400
        by.chain++
        by.chainTime = 4
      }
      e.hitAt = -9
      tell(by ? 'takedown' : 'wreck', j.id, by?.id)
    }
    const useItem = (j: Driver) => {
      if (!course || phase !== 'race') return
      const used = activate(j, a, course)
      if (!used) return
      tell(used.power, j.id, '', used.hit.length)
      for (const v of used.hit) tell('slowed', v.id, j.id)
    }
    const recover = (j: Driver) => {
      j.damage = Math.min(j.damage, 35)
      if (course) j.yaw = 0
      else {
        const quarter = Math.PI / 2,
          base = Math.round(j.yaw / quarter)
        const open = [0, 1, -1, 2].find(
          (o) =>
            !cityWall(j.x - Math.sin((base + o) * quarter) * 16, j.z - Math.cos((base + o) * quarter) * 16),
        )
        j.yaw = (base + (open ?? 0)) * quarter
      }
      j.vx = -Math.sin(j.yaw) * 15
      j.vz = -Math.cos(j.yaw) * 15
      j.spin = 0
      j.safe = 1.6
    }
    const read = (j: Driver, e: Extra): Input => {
      if (e.queue.length) {
        // Drop the oldest entries when packets arrive in a bunch, so delay never piles up.
        while (e.queue.length > 8) e.ack = e.queue.shift()!.seq
        const { seq, input } = e.queue.shift()!
        e.ack = seq
        e.heard = r.time
        return (e.held = input)
      }
      if (r.time - e.heard < 0.35 && e.held) return e.held
      const pad = r.pad(j.id)
      return {
        steer: pad.x,
        gas: pad.y,
        hand: pad.keys.includes('Space'),
        nitro: pad.keys.includes('ShiftLeft'),
      }
    }
    const lead = () => Math.max(0, ...people().map((j) => j.pos))
    const shared = { at: -1, a: [] as Driver[] }
    return {
      join(p) {
        const parts = ctx.workshopCar?.(p.id)
        if (parts) builds.set(p.id, parts)
        const last = a.length ? ranking().at(-1) : undefined,
          j = spawn(p.id)
        // Friends start in different cars.
        if (!r.solo) j.car = [0, 2, 4, 5, 6, 1][joined++ % 6]
        a.push(j)
        lineUp()
        if (phase === 'race' || phase === 'podium') {
          // Late drivers join at the back of the field.
          j.last = r.time
          if (last && !last.finish) {
            j.cp = last.cp
            j.lap = last.lap
            if (course) j.z = last.z + 14
          }
          reset(j)
          j.boost = 34
        }
      },
      leave(id) {
        const i = a.findIndex((j) => j.id === id)
        if (i >= 0) a.splice(i, 1)
        extra.delete(id)
        builds.delete(id)
        if (people().length) lineUp()
      },
      action(id, d) {
        const j = a.find((v) => v.id === id),
          e = extra.get(id)
        if (!j || !e) return
        if (d.type === 'drive') {
          const seq = Number(d.id)
          if (
            !Number.isSafeInteger(seq) ||
            seq <= e.ack ||
            seq <= (e.queue.at(-1)?.seq ?? 0) ||
            e.queue.length > 30
          )
            return
          e.queue.push({
            seq,
            input: {
              steer: clamp(d.x, -1, 1),
              gas: clamp(d.z, -1, 1),
              hand: d.key.includes('h'),
              nitro: d.key.includes('n'),
            },
          })
          return
        }
        shared.at = -1
        if (d.type === 'ready') {
          j.ready = true
          if (phase === 'garage') until = Math.min(until, r.time + (people().every((v) => v.ready) ? 0 : 5))
          else if (phase === 'podium' && people().every((v) => v.ready)) until = Math.min(until, r.time)
          return
        }
        if (j.finish) return
        if (d.type === 'item') return useItem(j)
        if (
          d.type === 'car' &&
          j.speed < 0.5 &&
          Number.isInteger(d.n) &&
          d.n >= 0 &&
          d.n < garage.length &&
          (d.n !== 3 || j.custom)
        )
          j.car = d.n
        if (d.type === 'shift' && !j.shift) {
          if (d.n === 0) j.manual = !j.manual
          else if (j.manual && Math.abs(d.n) === 1) {
            j.gear = clamp(j.gear + d.n, 1, 6)
            j.shift = 0.12
          }
        }
        if (d.type === 'reset' && phase === 'race' && !j.wreck) reset(j)
        else if (d.type === 'reset' && phase !== 'race') calm(j)
      },
      step(dt) {
        if (phase === 'garage' && r.time >= until) {
          phase = 'grid'
          start = until = r.time + 3.4
          for (const j of a) j.last = start
        }
        if (phase === 'garage' || phase === 'grid') {
          for (const j of a) {
            const e = extra.get(j.id)!
            if (j.bot) continue
            const input = read(j, e)
            if (phase === 'garage' && input.gas > 0 && !j.ready) {
              j.ready = true
              until = Math.min(until, r.time + (people().every((v) => v.ready) ? 0 : 5))
            }
            if (input.gas <= 0) e.pressed = 0
            else e.pressed ||= r.time
            j.rpm = Math.floor(j.rpm + ((input.gas > 0 ? 6900 : 950) - j.rpm) * 0.12)
          }
          if (r.time < start) return
          phase = 'race'
          tell('go')
          for (const j of a) {
            const { pressed } = extra.get(j.id)!
            const early = start - pressed
            if (pressed && early < 0.5) {
              j.boost = 67
              const push = 11
              j.vx = -Math.sin(j.yaw) * push
              j.vz = -Math.cos(j.yaw) * push
              tell('perfect', j.id)
            }
          }
        }
        if (phase === 'podium' && r.time >= until) return r.end(scores())
        const slow = r.time < slowUntil ? 0.3 : 1,
          simple = live ? streetTraffic(r.time) : [],
          traffic = simple.map((c, i) => wrecks.find((w) => w.i === i) ?? c)
        const front = lead()
        for (const w of wrecks) {
          w.vx *= Math.exp(-dt * 1.3)
          w.vz *= Math.exp(-dt * 1.3)
          w.x += w.vx * dt
          w.z += w.vz * dt
          w.yaw += w.spin * dt
          w.spin *= Math.exp(-dt * 1.5)
          const wall = cityWall(w.x, w.z)
          if (wall) {
            const into = w.vx * wall.nx + w.vz * wall.nz
            Object.assign(w, {
              x: wall.x,
              z: wall.z,
              vx: w.vx - wall.nx * into * 1.4,
              vz: w.vz - wall.nz * into * 1.4,
            })
          }
        }
        for (let i = wrecks.length - 1; i >= 0; i--) {
          const w = wrecks[i],
            home = simple[w.i]
          // Return to the lane once nobody is close enough to watch it happen.
          if (r.time > w.until && a.every((j) => Math.hypot(j.x - home.x, j.z - home.z) > 40))
            wrecks.splice(i, 1)
        }
        for (const [k, t] of taken) if (r.time > t) taken.delete(k)
        for (const j of a) {
          const e = extra.get(j.id)!
          const wasWrecked = j.wreck > 0
          let input = j.bot || j.away ? idle : read(j, e),
            tune = tuneOf(j)
          j.rate = slow
          if (j.bot && j.item && r.time >= e.useAt) useItem(j)
          if (j.bot || j.away) {
            e.mind ??= mind(1)
            const packs = course ? near(j) : a
            input = course
              ? coastBot(e.mind, j, course, packs, dt)
              : cityBot(e.mind, j, traffic as ReturnType<typeof streetTraffic>, packs, dt)
            // The field stretches and closes gently around the leading friend.
            const metres = ((front - j.pos) / 1000) * (city ? 190 : course!.length / 8)
            const help = clamp(1 + metres * 0.0007, 0.9, 1.08) * e.mind.skill
            tune = { ...tune, top: tune.top * help, push: tune.push * help }
            e.mind.stuck = j.speed < 2.5 && !j.wreck ? e.mind.stuck + dt : 0
            if (e.mind.stuck > 2) {
              e.mind.stuck = 0
              reset(j)
            }
            if (j.away) {
              input.nitro = false
              input.gas = Math.min(input.gas, j.speed > 30 ? 0 : 1)
            }
          }
          j.draft = drafting(j, course ? near(j) : a)
          const spun = j.pot
          const hit = course ? coastStep(j, input, tune, dt, course) : cityStep(j, input, tune, dt)
          if (hit) {
            if (spun > 60) tell('lost', j.id)
            tell('wall', j.id, '', hit)
            if (j.damage >= 100 || (hit > 9 && r.time - e.hitAt < 1.8)) wreck(j, e)
          }
          if (wasWrecked && !j.wreck) recover(j)
          if (live) {
            const event = encounter(j, traffic, dt, (i, power) => {
              if (power < 9) return
              const c = traffic[i],
                found = wrecks.find((w) => w.i === i)
              const w = found ?? { i, x: c.x, z: c.z, yaw: c.yaw, vx: c.vx, vz: c.vz, spin: 0, until: 0 }
              w.vx += j.vx * 0.62
              w.vz += j.vz * 0.62
              w.spin = clamp((Math.random() - 0.5) * power * 0.35, -7, 7)
              w.until = r.time + 5
              if (!found) wrecks.push(w)
            })
            if (event === 'crash') {
              if (spun > 60) tell('lost', j.id)
              j.pot = j.chain = j.chainTime = 0
              tell('crash', j.id, '', j.speed)
              if (j.damage >= 100) wreck(j, e)
            } else if (event) {
              j.chain++
              j.chainTime = 4
              j.pot += 90
              tell('pass', j.id, '', j.closePasses)
            }
          }
          if (course && !j.finish && !j.wreck && phase === 'race') {
            // Every driver gets one pick from each row, even in a crowded pack.
            for (const [k, until] of e.boxExpiry) if (r.time > until) e.boxExpiry.delete(k)
            if (!j.item)
              for (const [k, box] of boxes.entries()) {
                const i = k + cans.length
                if (
                  e.boxExpiry.has(i) ||
                  Math.abs(j.x - box.x) > 2.62 ||
                  Math.abs(distance(j.z + box.s, course.length)) > 1.8
                )
                  continue
                e.boxExpiry.set(i, r.time + 6)
                j.item = box.kind
                j.crates++
                e.useAt = r.time + 1.1 + Math.abs(j.x) * 0.19
                tell('crate', j.id, box.kind)
                break
              }
            if (!j.air && j.vz < -12)
              for (const pad of pads) {
                if (Math.abs(j.x - pad.x) > 3.1 || Math.abs(distance(j.z + pad.s, course.length)) > 3)
                  continue
                j.air = 0.92
                j.surge = Math.max(j.surge, 1.1)
                j.boost = Math.min(100, j.boost + 16)
                tell('launch', j.id)
                break
              }
          }
          for (const [i, [x, z]] of cans.entries()) {
            if (taken.has(i)) continue
            const dz = course
              ? gap(((j.z - z) / course.length) * 2 * Math.PI, 0) * (course.length / 2 / Math.PI)
              : j.z - z
            if ((j.x - x) ** 2 + dz * dz > 7.5) continue
            taken.set(i, r.time + 9)
            j.boost = clamp(j.boost + 34, 0, 100)
            tell('can', j.id, '', i)
          }
          // Style chains pay out after a short calm stretch.
          if (j.chainTime > 0 && !j.slide) {
            j.chainTime -= dt * slow
            if (j.chainTime <= 0 && j.pot > 0) {
              const won = Math.round(j.pot * (1 + Math.min(6, j.chain) * 0.25))
              j.style += won
              j.bestChain = Math.max(j.bestChain, won)
              j.boost = clamp(j.boost + Math.min(25, won * 0.04), 0, 100)
              if (won > 120) tell('bank', j.id, '', won)
              j.pot = j.chain = j.chainTime = 0
            }
          }
          j.topSpeed = Math.max(j.topSpeed, j.speed)
          if (!j.finish) progress(j, e)
        }
        for (let i = 0; i < a.length; i++)
          for (let k = i + 1; k < a.length; k++) {
            const p = a[i],
              q = a[k],
              turn = course ? Math.round((p.z - q.z) / course.length) * course.length : 0
            q.z += turn
            const before = [Math.hypot(p.vx, p.vz), Math.hypot(q.vx, q.vz)]
            const power = shove(p, q, tuneOf(p).mass, tuneOf(q).mass)
            q.z -= turn
            if (power < 2) continue
            const [hunter, prey] = before[0] >= before[1] ? [p, q] : [q, p],
              e = extra.get(prey.id)!
            e.hitBy = hunter.id
            e.hitAt = r.time
            if (power > 4) tell('shove', prey.id, hunter.id, power)
            if (power > 17 && !prey.wreck) wreck(prey, e)
          }
        if (phase !== 'race') return
        const clock = r.time - start,
          humans = people()
        if (humans.every((j) => j.finish) || (winner && r.time - winner > 30) || clock > (city ? 540 : 360)) {
          if (r.solo) r.end(scores())
          else podium()
        }
      },
      view: (id) => {
        if (shared.at !== r.time || shared.a.length !== a.length) {
          const order = ranking()
          shared.at = r.time
          shared.a = a.map((j) => {
            const o = { ...j, place: order.indexOf(j) + 1 } as Record<string, unknown>
            for (const k in o) if (typeof o[k] === 'number') o[k] = round(o[k])
            return o as Driver
          })
        }
        const j = a.find((v) => v.id === id)
        return {
          a: shared.a,
          phase,
          t: phase === 'garage' ? -20 : r.time - start,
          now: r.time,
          left: Math.max(0, until - r.time),
          ack: extra.get(id)?.ack ?? 0,
          ghost: r.solo && j && phase === 'race' ? ghost.frames[Math.floor(j.lapTime * 10)] : undefined,
          record: r.solo ? ghost.best : 0,
          wrecks: wrecks.map((w) => ({ ...w, x: round(w.x), z: round(w.z), yaw: round(w.yaw) })),
          taken: [...taken.keys(), ...(extra.get(id)?.boxExpiry.keys() ?? [])],
          order: ranking().map((v) => v.id),
          awards,
          slow: r.time < slowUntil,
        } satisfies RaceView
      },
      scores,
    }
    // Cars on other laps are moved to the same stretch of road before comparing distances.
    function near(j: Driver) {
      const { length } = course!
      return a.map((v) => {
        const turn = Math.round((j.z - v.z) / length) * length
        return v === j || !turn ? v : { ...v, z: v.z + turn }
      })
    }
    function progress(j: Driver, e: Extra) {
      let cleared: boolean
      if (course) {
        cleared = -j.z >= ((j.cp + 1) * course.length) / sectors
        j.pos = (-j.z / course.length) * sectors * 1000
        // Friends racing for the win get a slow motion finish.
        if (!photo && !r.solo && j.cp === total - 1) close(j, laps * course.length + j.z)
      } else {
        const n = j.cp % sectors,
          [x, z] = gates[n],
          d = Math.hypot(j.x - x, j.z - z)
        // Anywhere inside the crossing counts. The finish is the painted line itself.
        const reach = n === sectors - 1 ? 13.3 : 17
        cleared = (Math.abs(j.x - x) < reach && Math.abs(j.z - z) < 17) || cuts(n, j)
        j.pos = j.cp * 1000 + Math.max(0, 900 - d)
        if (!photo && !r.solo && j.cp === total - 1) close(j, d - 14)
      }
      j.lapTime = Math.max(0, r.time - j.last)
      if (r.solo && e.trace.length < 3600 && e.trace.length <= j.lapTime * 10)
        e.trace.push(
          city
            ? [round(j.x), round(j.z), round(j.yaw)]
            : [round(-j.z - j.lap * course!.length), round(j.x), round(j.yaw)],
        )
      if (!cleared) return
      j.cp++
      if (j.cp % sectors) return tell('gate', j.id, '', j.cp)
      j.damage = 0
      const record = !j.best || j.lapTime < j.best
      if (record) j.best = j.lapTime
      if (r.solo && e.trace.length < 3600 && (!ghost.best || j.lapTime < ghost.best)) {
        ghost = { best: j.lapTime, frames: e.trace }
        ctx.save({ ...save, [slot]: ghost })
      }
      e.trace = []
      j.lap++
      j.last = r.time
      if (j.lap < laps) return tell(record && j.lap > 1 ? 'best' : 'lap', j.id, '', j.lapTime)
      j.finish = r.time - start
      j.away = true
      if (!winner) winner = r.time
      tell('finish', j.id, '', a.filter((v) => v.finish).length)
    }
    function cuts(gate: number, j: Driver) {
      return inCut(j.x, j.z)?.gate === gate
    }
    function close(j: Driver, left: number) {
      if (left > 30 || winner) return
      const rival = a.find(
        (v) => v !== j && v.cp === j.cp && Math.hypot(v.x - j.x, course ? v.z - j.z : v.z - j.z) < 13,
      )
      if (!rival || (rival.bot && j.bot)) return
      photo = true
      slowUntil = r.time + 1.9
      tell('photo', j.id, rival.id)
    }
  })
