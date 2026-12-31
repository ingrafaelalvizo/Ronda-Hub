// Authoritative room: garage, shared track table, races and parties. Cars advance one step per received input.
import type { GameContext, GameServer, Player } from '../../packages/game-sdk'
import { autopilot, pilot, type Pilot } from './bot'
import { cleanCar, newCar, presets, specOf, type Car, type Spec } from './car'
import { apply, flip, op, readOp, starter, themes, Track, validData, type Op } from './draft'
import { maxPlayers } from './manifest'
import {
  carKeys,
  medalOf,
  type Cursor,
  type Event,
  type Phase,
  type Result,
  type SeatView,
  type Shelf,
  type View,
  type Where,
} from './net'
import { bases, deal, places, putKit, ringData, type Ring } from './party'
import {
  bump,
  events,
  idle,
  progress,
  readInput,
  spawn,
  speedOf,
  step,
  tick,
  type Body,
  type Input,
} from './physics'
import { addRecord, garage, maxGhost, planOf, readSave, slotCount } from './save'
import { spot, type TrackData } from './track'
import { dataOf, stages } from './tracks'

type Seat = {
  id: string
  name: string
  color: number
  bot: boolean
  here: boolean
  n: number
  car: Car
  spec: Spec
  ready: boolean
  vote: string
  where: Where
  track: string
  points: number
  // driving
  body?: Body
  run: number
  queue: { seq: number; input: Input }[]
  last: Input
  ack: number
  credit: number
  dry: number
  owed: number
  pilot?: Pilot
  done: number // total race time in seconds
  resets: number
  style: number // best drift of the race
  lapBest: number
  traps: number
  ghost: number[]
  // workshop
  undo: Op[]
  redo: Op[]
  hand: number[]
  picks: number
  cursorAt: number
  noise: number
}
const colors = [0xf0452c, 0x2b74e8, 0xffc52e, 0x18a878, 0xa34fd6, 0xff8a1f]
const robots = ['Bolt', 'Sprocket', 'Gizmo', 'Rusty', 'Widget', 'Clank']
const prizes = { grand: [12, 9, 7, 5, 4, 3], party: [8, 6, 5, 4, 3, 2] }
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const r3 = (n: number) => Math.round(n * 1000) / 1000
const r2 = (n: number) => Math.round(n * 100) / 100

export default function create(ctx: GameContext): GameServer {
  const mode = ctx.options.mode as View['mode'],
    laps = mode === 'party' ? 1 : Number(ctx.options.laps) || 3,
    rounds = mode === 'party' ? 5 : mode === 'grand' ? Number(ctx.options.races) || 3 : 1,
    racing = mode === 'grand' || mode === 'party',
    save = readSave(ctx.load(), ctx.ownerId)
  const seats: Seat[] = [],
    tracks = new Map<string, Track>()
  const rand = () => Math.random()
  let phase: Phase = 'shop',
    until = 0,
    round = 1,
    stage = '',
    results: Result[] = [],
    gap = 0,
    award = '',
    clock = 0,
    over = false,
    saveAt = 0,
    thought = 0,
    ring: Ring = { base: Math.floor(rand() * bases.length), items: [] },
    firstDone = 0
  const played: string[] = []
  // Robot lap that sets the medal times of a player's own track.
  const surveys = new Map<
    string,
    { rev: number; course: Track['course']; spec: Spec; body: Body; pilot: Pilot; n: number }
  >()
  const par = new Map<string, { rev: number; time: number }>()

  tracks.set('draft', new Track(starter()))
  save.tracks.forEach((t, i) => t && openSlot(i, t))
  function openSlot(i: number, t: TrackData) {
    const id = 'slot' + i,
      data = { ...t, id }
    if (tracks.has(id)) tracks.get(id)!.set(data)
    else tracks.set(id, new Track(data))
    par.delete(id)
  }
  const trackOf = (id: string) => {
    if (!tracks.has(id)) {
      const s = stages.find((s) => s.id === id)
      if (s) tracks.set(id, new Track(dataOf(s)))
    }
    return tracks.get(id)
  }
  const known = (id: unknown): id is string =>
    typeof id === 'string' &&
    (stages.some((s) => s.id === id) || id === 'draft' || (/^slot\d$/.test(id) && tracks.has(id)))
  const raceable = (id: string) => id !== 'draft' && known(id) && trackOf(id)!.course.closed
  const medalsFor = (id: string) => {
    const s = stages.find((s) => s.id === id)
    if (s) return s.medals as number[]
    const p = par.get(id)
    return p && p.rev === tracks.get(id)?.rev && p.time
      ? [0.92, 1, 1.09, 1.25].map((f) => r2(p.time * f))
      : []
  }
  const seat = (id: string) => seats.find((s) => s.id === id)
  const people = () => seats.filter((s) => !s.bot)
  const online = () => people().filter((s) => s.here)
  const hostId = () => (seat(ctx.ownerId)?.here ? ctx.ownerId : (online()[0]?.id ?? ctx.ownerId))
  const send = (e: Event, to?: string) => ctx.emit(e, to)
  const warn = (id: string, text: string) => send({ type: 'warn', text }, id)
  const store = () => {
    saveAt = clock + 90
  }
  const flush = () => {
    saveAt = 0
    save.plans = { all: planOf(save.cars[ctx.ownerId].car) }
    ctx.save(structuredClone(save))
  }
  const sendTrack = (id: string, to?: string) => {
    const t = trackOf(id)
    if (t) send({ type: 'track', id, rev: t.rev, data: t.data }, to)
  }
  const sendGhosts = (id: string, to?: string) =>
    send({ type: 'ghosts', id, list: save.records[id] ?? [] }, to)
  const setCar = (s: Seat, car: Car) => {
    s.car = car
    s.spec = specOf(car)
  }
  const garageOf = (id: string) => {
    if (!Object.prototype.hasOwnProperty.call(save.cars, id)) {
      // Friends start with different cars, so nobody mixes them up.
      save.cars[id] = garage(newCar(seats.length))
      // Forget the longest absent guest first.
      const names = Object.keys(save.cars)
      if (names.length > 24)
        delete save.cars[names.find((k) => k !== ctx.ownerId && !seat(k) && k !== id) ?? '']
    }
    return save.cars[id]
  }
  function makeSeat(id: string, name: string, car: Car, bot: boolean): Seat {
    let n = 0
    while (seats.some((s) => s.n === n)) n++
    const s: Seat = {
      id,
      name,
      color: colors.find((c) => !seats.some((s) => s.color === c)) ?? colors[n % colors.length],
      bot,
      here: true,
      n,
      car,
      spec: specOf(car),
      ready: false,
      vote: '',
      where: 'garage',
      track: stages[0].id,
      points: 0,
      run: 0,
      queue: [],
      last: idle(),
      ack: 0,
      credit: 0,
      dry: 0,
      owed: 0,
      done: 0,
      resets: 0,
      style: 0,
      lapBest: 0,
      traps: 0,
      ghost: [],
      undo: [],
      redo: [],
      hand: [],
      picks: 0,
      cursorAt: 0,
      noise: 0,
    }
    seats.push(s)
    return s
  }
  function place(s: Seat, slot: number, hold: number) {
    s.body = spawn(trackOf(s.track)!.course, s.spec, slot, hold)
    s.run++
    s.queue = []
    s.last = idle()
    s.dry = s.owed = s.credit = 0
    s.pilot = undefined
    s.done = s.resets = s.style = s.lapBest = s.traps = 0
    s.ghost = []
  }
  // Test drive from the grid or from any piece of the track.
  function test(s: Seat, id: string, piece?: number) {
    s.track = id
    s.where = 'drive'
    const t = trackOf(id)!,
      c = t.course
    place(s, seats.filter((o) => o !== s && o.where === 'drive' && o.track === id).length % 6, 0)
    const b = s.body!,
      p = piece === undefined ? undefined : c.pieces[piece]
    if (p) {
      const o = spot(p, p.back ? p.length - 2 : 2, 0),
        d = p.back ? -1 : 1
      b.x = o.x
      b.y = o.y + 0.9
      b.z = o.z
      b.gx = o.x
      b.gy = o.y + 0.4
      b.gz = o.z
      b.gd = Math.atan2(-o.tx * d, -o.tz * d)
      const yaw = b.gd / 2
      b.qx = b.qz = 0
      b.qy = Math.sin(yaw)
      b.qw = Math.cos(yaw)
      if (c.way.length) {
        let best = 1e9
        c.way.forEach((w, i) => {
          const q = (w.x - o.x) ** 2 + (w.y - o.y) ** 2 + (w.z - o.z) ** 2
          if (q < best) {
            best = q
            b.at = i
          }
        })
        b.ga = b.at
        const next = c.gates.findIndex((g) => g.at > b.at)
        b.gate = Math.max(0, next)
      }
    }
    sendTrack(id, s.id)
    sendGhosts(id, s.id)
  }
  const leaveCar = (s: Seat, where: Where) => {
    s.body = undefined
    s.pilot = undefined
    s.where = where
    s.queue = []
  }

  // Race flow
  function openShop() {
    phase = 'shop'
    until = 0
    results = []
    for (const s of seats) {
      s.ready = s.bot
      s.vote = ''
      leaveCar(s, 'garage')
    }
    for (let i = seats.length; i--;) if (seats[i].bot && mode === 'party') seats.splice(i, 1)
  }
  function openBuild() {
    phase = 'build'
    const many = online().length
    until = ctx.now() + 60000
    if (round === 1) {
      ring = { base: ring.base, items: [] }
      setRing(ring)
    }
    stage = 'party'
    fillGrid()
    for (const s of seats) {
      leaveCar(s, 'edit')
      s.track = 'party'
      s.ready = false
      s.hand = deal(round, rand)
      s.picks = many + seats.filter((o) => o.bot).length < 4 ? 2 : 1
    }
    sendTrack('party')
  }
  function setRing(next: Ring) {
    ring = next
    const data = ringData(ring)
    if (tracks.has('party')) tracks.get('party')!.set(data)
    else tracks.set('party', new Track(data))
  }
  function fillGrid() {
    const want =
      ctx.options.rivals === 'fill'
        ? maxPlayers
        : ctx.options.rivals === 'two'
          ? Math.min(maxPlayers, people().length + 2)
          : 0
    const bots = () => seats.filter((s) => s.bot)
    while (seats.length > Math.max(want, people().length) && bots().length)
      seats.splice(seats.indexOf(bots().at(-1)!), 1)
    while (seats.length < want) {
      const n = robots.findIndex((name) => !seats.some((s) => s.bot && s.name === name)),
        base = presets[(n + round) % presets.length].car
      const s = makeSeat(
        'robot' + n,
        robots[n],
        { ...base, number: 10 + n * 11, topper: [0, 5, 0, 4, 9, 0][n], horn: n },
        true,
      )
      s.car = { ...s.car, paint: [6, 4, 8, 14, 9, 12][n], second: [2, 10, 10, 1, 10, 2][n] }
      s.ready = true
    }
  }
  function chooseStage() {
    const count = new Map<string, number>()
    for (const s of online()) if (s.vote && raceable(s.vote)) count.set(s.vote, (count.get(s.vote) ?? 0) + 1)
    const most = Math.max(0, ...count.values()),
      best = [...count].filter(([, n]) => n === most).map(([id]) => id)
    if (best.length) return best[Math.floor(rand() * best.length)]
    const fresh = stages.filter((s) => !played.includes(s.id))
    return (fresh.length ? fresh : stages)[Math.floor(rand() * (fresh.length || stages.length))].id
  }
  function startRace() {
    if (mode === 'party') stage = 'party'
    else {
      stage = chooseStage()
      fillGrid()
    }
    played.push(stage)
    phase = 'race'
    until = 0
    firstDone = 0
    results = []
    gap = 0
    // The leaders of the cup start at the back.
    const order = [...seats].sort((a, b) => a.points - b.points || Number(a.bot) - Number(b.bot) || a.n - b.n)
    if (round === 1) order.sort(() => rand() - 0.5)
    order.forEach((s, i) => {
      s.where = 'race'
      s.track = stage
      s.ready = false
      place(s, i, 330)
    })
    sendTrack(stage)
  }
  const racers = () => seats.filter((s) => s.where === 'race' && s.body)
  const ranking = () => {
    const c = trackOf(stage)!.current
    return racers().sort((a, b) =>
      a.done && b.done
        ? a.done - b.done
        : a.done
          ? -1
          : b.done
            ? 1
            : progress(b.body!, c) - progress(a.body!, c),
    )
  }
  function endRace() {
    const order = ranking(),
      prize = mode === 'party' ? prizes.party : prizes.grand
    const quick = order.filter((s) => s.lapBest).sort((a, b) => a.lapBest - b.lapBest)[0],
      wild = order.filter((s) => s.style > 400).sort((a, b) => b.style - a.style)[0]
    results = order.map((s, i) => {
      const notes: string[] = []
      let points = prize[i] ?? 1
      if (!s.done) points = Math.ceil(points / 2)
      if (mode === 'grand' && s === quick && order.length > 1) {
        points++
        notes.push('Fastest lap +1')
      }
      if (mode === 'party') {
        if (s.done && !s.resets) {
          points += 2
          notes.push('Clean run +2')
        }
        if (s.traps) {
          points += s.traps
          notes.push(`Track traps +${s.traps}`)
        }
      }
      if (s === wild) notes.push(`Best drift ${Math.round(s.style)}`)
      s.points += points
      return {
        id: s.id,
        place: i + 1,
        time: r3(s.done),
        best: r3(s.lapBest),
        points,
        notes,
        drift: Math.round(s.style),
        resets: s.resets,
      }
    })
    gap = order[1]?.done && order[0]?.done ? r3(order[1].done - order[0].done) : 0
    award = gap && gap < 0.35 ? 'Photo finish' : order[0] ? `${order[0].name} wins` : ''
    phase = 'photo'
    until = ctx.now() + 4200
    ctx.changed()
  }
  function next() {
    if (round < rounds) {
      round++
      if (mode === 'party') openBuild()
      else openShop()
    } else {
      phase = 'final'
      until = ctx.now() + 15000
      for (const s of seats) s.ready = false
    }
  }
  const standings = () => [...seats].sort((a, b) => b.points - a.points)
  const scores = () =>
    people().map((s) => {
      if (racing) return { id: s.id, points: s.points, detail: `${s.car.name}, ${s.points} points` }
      const won = Object.keys(save.records).map((id) =>
        medalOf(save.records[id].find((r) => r.uid === s.id)?.time ?? 0, medalsFor(id)),
      )
      return {
        id: s.id,
        points: won.reduce((a, b) => a + b, 0),
        detail: `${s.car.name}, ${won.filter(Boolean).length} medals`,
      }
    })
  function end() {
    if (over) return
    over = true
    flush()
    ctx.finish(scores())
  }

  // One physics step of one car
  function drive(s: Seat, i: Input) {
    const b = s.body!,
      t = trackOf(s.track)!,
      c = t.current,
      wasLap = b.lap
    step(b, i, s.spec, c)
    if (b.drift > s.style) s.style = b.drift
    if (s.where === 'drive') {
      // Ten samples per second make a ghost.
      if (b.lap > 0 && b.clock % 6 === 0 && s.ghost.length < maxGhost)
        s.ghost.push(
          Math.round(b.x * 100),
          Math.round(b.y * 100),
          Math.round(b.z * 100),
          Math.round(b.qx * 1000),
          Math.round(b.qy * 1000),
          Math.round(b.qz * 1000),
          Math.round(b.qw * 1000),
        )
    }
    for (const e of [...events]) {
      if (e === 'reset') s.resets++
      if (e === 'wreck' && s.where === 'race' && mode === 'party') {
        const by = c.pieces[c.way[b.at]?.piece]?.by,
          maker = by && by !== s.id ? seat(by) : undefined
        if (maker && maker.traps < 3) {
          maker.traps++
          send({ type: 'trap', id: s.id, by: maker.id })
        }
      }
      if (e !== 'lap') continue
      const time = r3(b.last)
      if (!s.lapBest || time < s.lapBest) s.lapBest = time
      if (s.where === 'race') {
        const done = b.lap > laps
        send({ type: 'lap', id: s.id, time, best: s.lapBest === time, medal: 0, record: false })
        if (done && !s.done) {
          s.done = b.lapAt * tick
          firstDone ||= clock
          s.pilot ??= pilot(c, s.spec, 0.7)
          send({
            type: 'done',
            id: s.id,
            place: racers().filter((o) => o.done && o.done <= s.done).length,
            time: r3(s.done),
          })
          ctx.changed()
        }
      } else if (!s.bot) {
        const medal = medalOf(time, medalsFor(s.track)),
          record =
            s.track !== 'draft' &&
            !!t.data &&
            addRecord(save, s.track, { uid: s.id, name: s.name, time, car: s.car, ghost: s.ghost })
        send({ type: 'lap', id: s.id, time, best: s.lapBest === time, medal, record })
        if (record) {
          for (const o of people()) if (o.track === s.track && o.where === 'drive') sendGhosts(s.track, o.id)
          store()
          ctx.changed()
        }
      }
    }
    if (b.lap !== wasLap) s.ghost = []
  }
  function advance(s: Seat) {
    const b = s.body!,
      c = trackOf(s.track)!.current
    if (s.bot || s.done) {
      // Robots and finished cars drive themselves. Inputs are still confirmed so the client stays in step.
      if (!s.pilot) {
        // One racing line per tick keeps the start of a race smooth.
        if (thought === clock) return drive(s, idle())
        thought = clock
        s.pilot = pilot(c, s.spec, s.bot ? 0.86 + ((s.n * 7 + round * 3) % 6) * 0.022 : 0.7)
      }
      if (s.bot) s.pilot.mood = s.n + 1
      const i = autopilot(b, s.spec, c, s.pilot)
      if (s.done) {
        i.gas *= 0.5
        i.boost = 0
      }
      drive(s, i)
      if (s.queue.length) s.ack = s.queue.at(-1)!.seq
      s.queue = []
      return
    }
    s.credit = Math.min(s.credit + 1, 18)
    if (!s.queue.length) {
      // A silent client coasts after a fifth of a second. Its late inputs are then skipped.
      if (++s.dry > 12) {
        drive(s, { ...s.last, boost: 0, reset: 0, shift: 0, gas: s.dry > 30 ? 0 : s.last.gas })
        s.owed = s.dry > 45 ? 0 : s.owed + 1
      }
      return
    }
    s.dry = 0
    for (let n = 0; s.queue.length && s.credit > 0 && n < (s.queue.length > 3 ? 2 : 1); n++) {
      const q = s.queue.shift()!
      s.ack = q.seq
      s.last = q.input
      if (s.owed > 0) {
        s.owed--
        n--
        continue
      }
      s.credit--
      drive(s, q.input)
      if (!s.body) return
    }
  }
  function contacts() {
    const list = seats.filter((s) => s.body && !(s.where === 'drive' && mode === 'trial'))
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i],
          b = list[j]
        if (a.track !== b.track || a.where !== b.where || a.body!.hold > 0) continue
        const hit = bump(a.body!, a.spec, b.body!, b.spec)
        if (hit > 1.2) send({ type: 'bump', a: a.id, b: b.id, v: r2(hit) })
        else if (!hit) miss(a, b)
      }
  }
  // Passing very close at speed winds the spring a little.
  function miss(a: Seat, b: Seat) {
    const p = a.body!,
      q = b.body!,
      dx = p.x - q.x,
      dz = p.z - q.z,
      d = dx * dx + dz * dz
    if (d > 9.5 || Math.abs(p.y - q.y) > 1.5) return
    const v = Math.hypot(p.vx - q.vx, p.vz - q.vz)
    if (v < 7) return
    for (const s of [a, b]) {
      if (s.body!.near || speedOf(s.body!) < 12) continue
      s.body!.near = 90
      s.body!.boost = Math.min(100, s.body!.boost + 8)
      if (!s.bot) send({ type: 'near', id: s.id }, s.id)
    }
  }
  function broadcast() {
    const list: number[][] = []
    for (const s of seats) {
      const b = s.body
      if (!b) continue
      const i = s.last,
        c = trackOf(s.track)!.current,
        flags =
          (i.brake > 0.1 && b.gear >= 0 ? 1 : 0) |
          (b.burst ? 2 : 0) |
          (b.out ? 4 : 0) |
          (s.done ? 8 : 0) |
          (i.gas > 0.2 || s.bot ? 16 : 0) |
          (b.safe ? 32 : 0)
      const v: Record<(typeof carKeys)[number], number> = {
        n: s.n,
        x: r3(b.x),
        y: r3(b.y),
        z: r3(b.z),
        qx: r3(b.qx),
        qy: r3(b.qy),
        qz: r3(b.qz),
        qw: r3(b.qw),
        steer: r2(b.steer),
        rpm: Math.round(b.rpm),
        spin: Math.round((b.s2 + b.s3) * 5) / 10,
        slip: r2(b.slip),
        gear: b.gear,
        flags,
        floor: b.floor,
        at: b.at,
        lap: b.lap,
        prog: s.done ? 1000 - s.done / 1000 : r3(progress(b, c)),
        drift: Math.round(b.drift),
        c0: r2(b.c0),
        c1: r2(b.c1),
        c2: r2(b.c2),
        c3: r2(b.c3),
        hold: b.hold,
      }
      list.push(carKeys.map((k) => v[k]))
    }
    if (list.length) send({ type: 'cars', t: clock, list })
    for (const s of people())
      if (s.body && s.here)
        send(
          { type: 'me', ack: s.ack, body: s.body, track: s.track, rev: trackOf(s.track)!.built, run: s.run },
          s.id,
        )
  }
  function survey() {
    for (const [id, t] of tracks) {
      if (!/^slot/.test(id) || par.get(id)?.rev === t.rev || surveys.has(id)) continue
      const course = t.course
      if (!course.closed) {
        par.set(id, { rev: t.rev, time: 0 })
        continue
      }
      const spec = specOf(presets[0].car)
      surveys.set(id, {
        rev: t.rev,
        course,
        spec,
        body: spawn(course, spec, 0, 0),
        pilot: pilot(course, spec, 1),
        n: 0,
      })
      return
    }
    const [id, job] = surveys.entries().next().value ?? []
    if (!id || !job) return
    for (let i = 0; i < 40; i++) {
      step(job.body, autopilot(job.body, job.spec, job.course, job.pilot), job.spec, job.course)
      if (job.body.lap < 3 && ++job.n < 60 * 240) continue
      surveys.delete(id)
      if (tracks.get(id)?.rev === job.rev) par.set(id, { rev: job.rev, time: job.body.best })
      ctx.changed()
      return
    }
  }
  const readyAll = () => online().length > 0 && online().every((s) => s.ready)
  function flow() {
    const now = ctx.now()
    if (phase === 'shop' && racing) {
      const all = online(),
        ready = all.filter((s) => s.ready).length
      if (readyAll()) begin()
      else if (!until && ready && ready * 2 >= all.length) {
        until = now + 40000
        ctx.changed()
      } else if (until && !ready) {
        until = 0
        ctx.changed()
      } else if (until && now >= until) begin()
    } else if (phase === 'build') {
      // Robots pick after a short think.
      for (const s of seats) if (s.bot && s.picks && rand() < 0.012) auto(s)
      const left = seats.filter((s) => s.picks && (s.bot || s.here))
      if (now >= until)
        left.forEach((s) => {
          while (s.picks) auto(s)
        })
      if (!left.length) {
        startRace()
        ctx.changed()
      }
    } else if (phase === 'race') {
      const list = racers(),
        humans = list.filter((s) => !s.bot && s.here)
      if (!list.length || !people().length) return
      if (firstDone && !until) {
        until = now + 40000
        ctx.changed()
      }
      const settled = humans.every((s) => s.done) && list.some((s) => s.done)
      if (settled && !list.every((s) => s.done) && until - now > 6000) {
        until = now + 6000
        ctx.changed()
      }
      if (list.every((s) => s.done) || (until && now >= until)) endRace()
    } else if (phase === 'photo' && now >= until) {
      phase = 'podium'
      until = now + 14000
      for (const s of seats) s.ready = s.bot
      ctx.changed()
    } else if (phase === 'podium' && (now >= until || readyAll())) {
      next()
      ctx.changed()
    } else if (phase === 'final' && (now >= until || readyAll())) end()
  }
  function begin() {
    if (mode === 'party') openBuild()
    else startRace()
    ctx.changed()
  }
  function auto(s: Seat) {
    const options = s.hand.flatMap((k) => places(ring, k).map((p) => ({ kit: k, ...p })))
    // Spread the fun: prefer stretches nobody has touched yet.
    const free = options.filter(
      (o) => !ring.items.some((i) => i.part === o.part && Math.abs(i.at - o.at) < 4),
    )
    const pick = (free.length ? free : options)[Math.floor(rand() * (free.length || options.length))]
    if (!pick) {
      s.picks = 0
      return
    }
    lay(s, pick.kit, pick.part, pick.at)
  }
  function lay(s: Seat, kit: number, part: number, at: number) {
    const result = putKit(ring, { kit, part, at, by: s.id })
    if (!result) return false
    setRing(result)
    s.picks--
    s.hand = s.picks
      ? s.hand.map((k) => (k === kit ? (deal(round, rand).find((n) => !s.hand.includes(n)) ?? k) : k))
      : []
    send({ type: 'kit', by: s.id, kit })
    sendTrack('party')
    ctx.changed()
    return true
  }
  // Track table
  const draft = () => tracks.get('draft')!
  function change(s: Seat, o: Op, from?: 'undo' | 'redo') {
    const done = apply(draft().data, o)
    if (typeof done === 'string') {
      if (done) warn(s.id, from ? 'That change no longer fits.' : done)
      return
    }
    draft().rev++
    if (from !== 'redo') (from === 'undo' ? s.redo : s.undo).push(flip(done))
    else s.undo.push(flip(done))
    if (!from) s.redo = []
    if (s.undo.length > 60) s.undo.shift()
    sendTrack('draft')
    ctx.changed()
  }
  function replace(data: TrackData, s: Seat) {
    const old = draft().data
    draft().set({ ...data, id: 'draft' })
    for (const o of seats) o.undo = o.redo = []
    // Loading another track over your work can be undone in one step.
    s.undo = [op({ add: old.pieces, del: data.pieces, plant: old.decor, clear: data.decor })]
    sendTrack('draft')
    ctx.changed()
  }
  const canEdit = () => phase === 'shop'

  function action(id: string, raw: unknown) {
    const s = seat(id)
    if (!s || s.bot || over || !raw || typeof raw !== 'object') return
    const d = raw as Record<string, unknown>
    switch (d.type) {
      case 'drive': {
        if (
          !s.body ||
          !Array.isArray(d.list) ||
          d.list.length > 12 ||
          !finite(d.seq) ||
          !Number.isInteger(d.seq) ||
          d.run !== s.run
        )
          return
        let seq = d.seq
        for (const item of d.list) {
          const input = readInput(item)
          if (!input) return
          const newest = s.queue.at(-1)?.seq ?? s.ack
          if (seq > newest && seq < newest + 600 && s.queue.length < 40) s.queue.push({ seq, input })
          seq++
        }
        return
      }
      case 'sync': {
        const at = s.where === 'edit' && phase === 'shop' ? 'draft' : s.track
        sendTrack(at, id)
        if (s.where === 'drive') sendGhosts(at, id)
        return
      }
      case 'peek':
        if (known(d.track) || (d.track === 'party' && tracks.has('party'))) sendTrack(d.track as string, id)
        return
      case 'car': {
        if (s.where === 'race' && phase === 'race') return
        setCar(s, cleanCar(d.car))
        garageOf(id).car = s.car
        if (s.where === 'drive') place(s, 0, 0)
        store()
        return ctx.changed()
      }
      case 'slot': {
        if (
          !Number.isInteger(d.n) ||
          (d.n as number) < 0 ||
          (d.n as number) >= slotCount ||
          (s.where === 'race' && phase === 'race')
        )
          return
        const g = garageOf(id),
          n = d.n as number
        if (d.act === 'save') g.slots[n] = { ...s.car }
        else if (d.act === 'load' && g.slots[n]) {
          setCar(s, { ...g.slots[n]! })
          g.car = s.car
        } else return
        store()
        return ctx.changed()
      }
      case 'go': {
        if (phase !== 'shop') return
        if (d.to === 'garage' || d.to === 'edit') {
          leaveCar(s, d.to)
          if (d.to === 'edit') sendTrack('draft', id)
        } else if (d.to === 'drive') {
          const to = d.track ?? s.track
          if (!known(to)) return
          if (!trackOf(to)!.data.pieces.length) return warn(id, 'Place a few pieces first.')
          test(s, to, Number.isInteger(d.piece) && (d.piece as number) >= 0 ? (d.piece as number) : undefined)
        } else return
        return ctx.changed()
      }
      case 'pick':
        if (phase !== 'shop' || !known(d.track) || d.track === 'draft') return
        if (!raceable(d.track)) return warn(id, 'That track is not finished yet.')
        s.vote = d.track
        return ctx.changed()
      case 'ready':
        if (phase !== 'shop' && phase !== 'podium' && phase !== 'final') return
        if (phase === 'shop' && !racing) return
        s.ready = d.on !== false
        return ctx.changed()
      case 'start':
        if (id !== hostId()) return
        if (phase === 'shop' && racing) begin()
        else if (phase === 'podium') {
          next()
          ctx.changed()
        } else if (phase === 'shop' || phase === 'final') end()
        return
      case 'edit': {
        if (!canEdit()) return
        const o = readOp(d)
        if (!o) return warn(id, 'That does not fit on the map.')
        return change(s, o)
      }
      case 'undo':
      case 'redo': {
        if (!canEdit()) return
        const o = s[d.type].pop()
        if (o) change(s, o, d.type)
        return ctx.changed()
      }
      case 'theme':
        if (!canEdit() || !themes.includes(d.theme as 'meadow')) return
        draft().set({ ...draft().data, theme: d.theme as 'meadow' })
        sendTrack('draft')
        return ctx.changed()
      case 'name': {
        if (!canEdit() || typeof d.name !== 'string') return
        draft().set({ ...draft().data, name: validData({ pieces: [], name: d.name })!.name })
        sendTrack('draft')
        return ctx.changed()
      }
      case 'load':
        if (!canEdit()) return
        if (d.track === 'empty') return replace({ ...starter(), pieces: [] }, s)
        if (d.track === 'starter') return replace(starter(), s)
        if (!known(d.track) || d.track === 'draft') return
        return replace(structuredClone(trackOf(d.track)!.data), s)
      case 'store': {
        if (!canEdit() || !Number.isInteger(d.n) || (d.n as number) < 0 || (d.n as number) >= slotCount)
          return
        const n = d.n as number,
          data = structuredClone(draft().data)
        if (!data.pieces.length) return warn(id, 'There is nothing to save yet.')
        save.tracks[n] = { ...data, id: 'slot' + n }
        delete save.records['slot' + n]
        openSlot(n, save.tracks[n]!)
        store()
        send({ type: 'info', text: `${s.name} saved "${data.name}"` })
        return ctx.changed()
      }
      case 'cursor': {
        if (clock - s.cursorAt < 3 || ![d.x, d.z, d.y, d.k, d.d, d.m].every(finite)) return
        s.cursorAt = clock
        const n = (v: unknown, hi: number) => Math.max(-1, Math.min(hi, Math.round(v as number)))
        const c: Cursor = {
          id,
          x: n(d.x, 99),
          z: n(d.z, 99),
          y: n(d.y, 12),
          k: n(d.k, 99),
          d: n(d.d, 3),
          m: n(d.m, 9),
        }
        for (const o of online()) if (o !== s && o.where === 'edit') send({ type: 'cursor', c }, o.id)
        return
      }
      case 'kit': {
        if (
          phase !== 'build' ||
          !s.picks ||
          !Number.isInteger(d.kit) ||
          !s.hand.includes(d.kit as number) ||
          !Number.isInteger(d.part) ||
          !Number.isInteger(d.at)
        )
          return
        if (!lay(s, d.kit as number, d.part as number, d.at as number))
          warn(id, 'No room there. Try another stretch.')
        return
      }
      case 'horn':
        if (clock - s.noise < 20) return
        s.noise = clock
        send({ type: 'horn', id })
    }
  }

  function shelf(id: string): Shelf[] {
    const one = (
      key: string,
      data: { name: string; theme: Shelf['theme'] },
      length: number,
      ok: boolean,
      rev: number,
    ): Shelf => {
      const medals = medalsFor(key),
        list = save.records[key] ?? [],
        mine = list.find((r) => r.uid === id)
      return {
        id: key,
        name: data.name,
        theme: data.theme,
        length,
        medals,
        ok,
        rev,
        mine: mine ? { time: mine.time, medal: medalOf(mine.time, medals) } : null,
        top: list.slice(0, 5).map(({ name, time }) => ({ name, time })),
      }
    }
    return [
      ...stages.map((s) => one(s.id, s, 0, true, 1)),
      ...save.tracks.flatMap((t, i) => {
        const track = tracks.get('slot' + i)
        return t && track
          ? [one('slot' + i, t, Math.round(track.course.length), track.course.closed, track.rev)]
          : []
      }),
    ]
  }
  if (mode === 'party') setRing(ring)

  return {
    join(p: Player) {
      const old = seat(p.id)
      if (old) {
        old.here = true
        old.name = p.name
        old.queue = []
        return ctx.changed()
      }
      // A robot gives up its place to a friend between races.
      if (seats.length >= maxPlayers && phase !== 'race') {
        const n = seats.findLastIndex((s) => s.bot)
        if (n >= 0) seats.splice(n, 1)
      }
      const s = makeSeat(p.id, p.name, garageOf(p.id).car, false)
      if (phase === 'build') {
        s.where = 'edit'
        s.track = 'party'
        s.hand = deal(round, rand)
        s.picks = 1
      }
      ctx.changed()
    },
    leave(id) {
      const n = seats.findIndex((s) => s.id === id)
      if (n < 0) return
      seats.splice(n, 1)
      ctx.changed()
    },
    action,
    tick() {
      if (over) return
      clock++
      const present = new Set(ctx.players().map((p) => p.id))
      if (clock % 30 === 0) for (const s of people()) s.here = present.has(s.id)
      if (phase === 'race' || phase === 'shop' || phase === 'photo') {
        // Test drivers get fresh builds of a track under construction, but not on every single edit.
        if (clock % 24 === 0)
          for (const s of seats) if (s.body && s.where === 'drive') trackOf(s.track)!.course
        for (const s of seats) if (s.body) advance(s)
        contacts()
        if (clock % 2 === 0) broadcast()
      }
      flow()
      if (over) return
      if (phase === 'shop') survey()
      if (saveAt && clock >= saveAt) flush()
    },
    view(id): View {
      const s = seat(id)
      const seatView = (o: Seat): SeatView => ({
        id: o.id,
        name: o.name,
        color: o.color,
        bot: o.bot,
        here: o.here,
        car: o.car,
        ready: o.ready,
        vote: o.vote,
        where: o.where,
        track: o.track,
        points: o.points,
        picks: o.picks,
        n: o.n,
      })
      const mine = save.cars[id]
      return {
        mode,
        phase,
        until,
        round,
        rounds,
        laps,
        host: hostId(),
        stage,
        revs: Object.fromEntries([...tracks].map(([k, t]) => [k, t.rev])),
        seats: (phase === 'final' ? standings() : seats).map(seatView),
        shelf: shelf(id),
        results,
        gap,
        award,
        hand: s?.hand ?? [],
        ring: mode === 'party' ? ring : null,
        slots: mine?.slots ?? [],
        undo: s?.undo.length ?? 0,
        redo: s?.redo.length ?? 0,
        draft: { name: draft().data.name, theme: draft().data.theme, pieces: draft().data.pieces.length },
      }
    },
    busy: () => false,
    scores,
    dispose() {
      if (saveAt) flush()
    },
  }
}
