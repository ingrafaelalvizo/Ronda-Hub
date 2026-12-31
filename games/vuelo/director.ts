import { responsible, type Advisory } from './systems'
import { cabinService } from './service'
import { juice, lunch, luggage } from './galley'
import { clamp, distance, type Packet, type Room } from '../common/net'
import { companyDesk, rosterAirline } from './airline'
import {
  distanceTo,
  crewDuties,
  type CrewDuty,
  nearestJob,
  replies,
  sector,
  sectors,
  signals,
  stations,
  type Job,
  type Walker,
} from './cabin'

function knownCareer(data: any) {
  return (
    data?.version === 1 &&
    Number.isSafeInteger(data.landings) &&
    data.landings >= 0 &&
    data.landings < 1e9 &&
    Number.isSafeInteger(data.best) &&
    data.best >= 0 &&
    data.best < 1e6
  )
}
export function newRoster(data: any) {
  const valid = knownCareer(data)
  const career = { landings: valid ? data.landings : 0, best: valid ? data.best : 0 }
  return {
    jobs: [] as Job[],
    support: 'standby' as CrewDuty,
    readyAt: 0,
    delegated: 0,
    openBins: [] as number[],
    belts: 0,
    squall: 0,
    bump: 0,
    service: 0,
    request: 0,
    call: 0,
    chain: 0,
    bestChain: 0,
    code: '',
    readback: false,
    faultAt: 0,
    fire: 0,
    advisory: null as Advisory | null,
    cargo: '',
    matched: 0,
    missed: 0,
    resolved: 0,
    fireAt: 0,
    leak: false,
    broadcast: '',
    until: 0,
    report: '',
    medal: '',
    award: '',
    career,
    paint: Math.min(3, career.landings),
    ...rosterAirline(valid ? data.airline : undefined),
  }
}
export type Flight = ReturnType<typeof newRoster> & {
  a: Walker[]
  pilot: string
  roles: Record<string, string>
  elapsed: number
  comfort: number
  radio: boolean
  bus: boolean
  sensor: boolean
  d: number
  length: number
  started: boolean
  roll: number
  v: number
  y: number
  fuel: number
  touch: number
  incident: boolean
  weather: string
  wx: { name: string; eta: number }
  antiIce: boolean
  school: boolean
  check: boolean
  sign: boolean
  assist: boolean
  landed: boolean
}
export function director(r: Room, s: Flight, log: (m: string, id?: string) => void, save: any) {
  const legacy = knownCareer(save) ? save.legacy : save
  const desk = companyDesk(
    r,
    s,
    () => {
      r.ctx.save({
        version: 1,
        ...s.career,
        ...(s.airline ? { airline: structuredClone(s.airline) } : {}),
        ...(legacy === undefined ? {} : { legacy }),
      })
    },
    log,
  )
  const enabled = r.options.incident !== 'none'
  let next = 20,
    seq = 0,
    medical = false,
    stormAt = 0.16,
    beltStart = 0,
    nextCat = 0,
    lastAuto = 0
  const solo = () => s.a.length === 1
  const ping = (q: Walker, key: string) => {
    if (!signals.includes(key) || r.time - q.ping < 3) return
    q.ping = r.time
    s.broadcast = (r.ctx.players().find((p) => p.id === q.id)?.name || 'Crew') + ' · ' + key
    s.until = s.elapsed + 4
    r.sound(820)
  }
  function sync() {
    s.request = s.jobs[0]?.kind ?? 0
    s.call = s.jobs[0]?.seat ?? 0
  }
  function add(kind: number, seat: number) {
    if (s.jobs.length >= 5 || s.jobs.some((j) => j.seat === seat)) return
    const duration = kind === lunch || kind === juice ? 52 : kind === 7 || kind === luggage ? 40 : 28
    s.jobs.push({ kind, seat, started: s.elapsed, until: s.elapsed + duration })
    if (kind === 6) nextCat = s.elapsed + 5
    sync()
  }
  function serve(job: Job, q?: Walker) {
    if (q) {
      q.helped++
      q.target = -1
      q.holding = 0
      s.bestChain = Math.max(s.bestChain, ++s.chain)
      s.comfort = clamp(s.comfort + (q.carrying ? 8 : 5), 0, 100)
      if (job.kind === q.dish && --q.portions <= 0) q.dish = 0
      q.carrying = q.cart || q.dish > 0
      log(replies[job.kind], q.id)
    }
    s.service++
    s.jobs.splice(s.jobs.indexOf(job), 1)
    sync()
  }
  function secure(index: number, q?: Walker) {
    if (s.belts & (1 << index)) return
    s.belts |= 1 << index
    if (q) {
      q.fixes++
      log(sectors[index] + ' rows buckled', q.id)
    }
  }
  const service = cabinService(s, log, serve, add)
  function repair(q: Walker, a: Packet) {
    if (a.type === 'airline' || a.type === 'aircraft') return desk.action(q.id, a)
    const captain = q.id === s.pilot
    if (captain && a.type === 'duty' && Object.hasOwn(crewDuties, a.key) && s.support !== a.key) {
      s.support = a.key as CrewDuty
      s.readyAt = s.elapsed + 3
      log('Relief crew · ' + crewDuties[s.support])
    }
    const near = (i: number) => q.walk && distance(q, stations[i]) < 2.05
    const atPanel = near(0) || responsible(s, q.id, 'Engineer')
    if (a.type === 'ping') ping(q, a.key)
    if (a.type === 'relay' && !captain && !s.radio && s.code && r.time - q.ping > 2) {
      q.ping = r.time
      s.broadcast = 'Tower code ' + s.code
      s.until = s.elapsed + 6
      r.sound(820)
    }
    if (
      a.type === 'paint' &&
      !s.airline &&
      captain &&
      !s.started &&
      Number.isInteger(a.n) &&
      a.n >= 0 &&
      a.n <= Math.min(3, s.career.landings)
    )
      s.paint = a.n
    if (q.walk && q.stumble > 0) return
    service.interact(q, a)
    if (a.type === 'belt' && q.walk && q.seat < 0 && s.squall > 0) secure(sector(q.z), q)
    if (a.type === 'cart' && q.walk && q.seat < 0 && (near(2) || q.cart)) {
      q.cart = !q.cart
      if (!q.cart) q.portions = Math.min(1, q.portions)
      q.carrying = q.cart || q.dish > 0
      log(q.cart ? 'Trolley ready · prepare three portions at a time' : 'Trolley stowed', q.id)
    }
    if (
      a.type === 'supplies' &&
      q.walk &&
      q.seat < 0 &&
      (near(2) || near(5) || near(6)) &&
      (!q.carrying || (q.dish && !q.cart))
    ) {
      q.dish = q.portions = 0
      q.carrying = true
      log('Tray and first aid collected', q.id)
    }
    if (a.type === 'service' && q.walk && q.seat < 0) {
      const job =
        a.key === 'bag'
          ? s.jobs.find((j) => j.kind === luggage && j.seat === a.n && distanceTo(q, j) < 1.42)
          : nearestJob(q, s.jobs)
      if (!job) return
      if (service.respond(q, job, a)) return
      if (job.kind === 7 && (!q.carrying || (q.dish && !q.cart))) {
        log('Pick up first aid at the wing exits')
        return
      }
      if (q.carrying || job.kind === 6) serve(job, q)
      else if (q.target !== job.seat) {
        q.target = job.seat
        q.holding = 0
      }
    } else if (a.type === 'service' && solo() && !q.walk && s.jobs.length && s.elapsed - lastAuto > 8) {
      serve(s.jobs[0])
      lastAuto = s.elapsed
      log('Cabin assistance sent')
    }
    if (
      a.type === 'code' &&
      s.code &&
      !s.radio &&
      s.bus &&
      (near(1) || s.roles[q.id] === 'First officer' || (!q.walk && captain))
    ) {
      if (a.key !== s.code) {
        log('Wrong frequency · ask the crew to repeat')
        return
      }
      s.radio = s.readback = true
      q.fixes++
      log('Readback correct · tower cleared us', q.id)
    }
    if (a.type === 'match' && s.cargo && responsible(s, q.id, 'Dispatch') && /^[0-3]$/.test(a.key)) {
      if (a.key !== s.cargo[s.matched]) {
        s.matched = 0
        s.comfort = Math.max(0, s.comfort - 1)
        log('Sequence restarted · follow the symbols from left to right')
      } else if (++s.matched === s.cargo.length) {
        s.cargo = ''
        q.fixes++
        log('Cargo alarm cleared · all parcels located', q.id)
      } else r.sound(640 + 80 * s.matched)
    }
    if (a.type === 'crossfeed' && s.leak && atPanel) {
      s.leak = false
      q.fixes++
      s.fuel = Math.min(100, s.fuel + 6)
      log('Reserve tank online · leak isolated', q.id)
    }
    if (a.type === 'isolate' && s.fire === 1 && !q.walk && captain) {
      s.fire = 2
      q.fixes++
      log('Engine isolated · discharge at forward left', q.id)
    }
    if (
      a.type === 'foam' &&
      s.fire === 2 &&
      (near(0) ||
        s.roles[q.id] === 'Engineer' ||
        (!q.walk && captain && (solo() || s.elapsed - s.fireAt > 14)))
    ) {
      s.fire = 0
      q.fixes++
      log('Fire out · standby engine online', q.id)
    }
  }
  function tick(dt: number, progress: number) {
    const now = s.elapsed
    for (const q of s.a) {
      if (q.target < 0) continue
      const job = s.jobs.find((j) => j.seat === q.target)
      if (!q.walk || q.seat >= 0 || !job || distanceTo(q, job) >= 1.88) {
        q.target = -1
        q.holding = 0
        continue
      }
      q.holding += dt / 1.45
      if (q.holding >= 1) serve(job, q)
    }
    if (s.school) return
    if (now >= next && progress < 0.93) {
      const rotation = [1, 2, luggage, lunch, 5, juice, 6, 3, 4]
      const kind = rotation[seq % rotation.length]
      const row = (seq * 11 + 2) % 24
      const seat = row * 7 + (seq % 2 ? 6 : kind === luggage ? 0 : 3)
      add(kind, seat)
      if (kind === lunch || kind === juice) {
        // Nearby orders make a stocked trolley useful to the whole crew.
        const count = s.a.some((q) => q.cart) ? 3 : s.a.length >= 3 ? 2 : 1
        for (let i = 1; i < count; i++) {
          const adjacent = row < 12 ? row + 3 * i : row - 3 * i
          add(kind, adjacent * 7 + (seat % 7))
        }
      }
      next += Math.max(5, 16 - 2 * s.a.length)
      seq++
    }
    if (s.support === 'service' && now >= s.readyAt) {
      const job = s.jobs.find(
        (j) => now - j.started > 5 && !j.holder && !s.a.some((q) => q.target === j.seat),
      )
      if (job) {
        serve(job)
        s.readyAt = now + 9
        s.delegated++
        s.comfort = Math.min(100, s.comfort + 2)
      }
    }
    for (let i = s.jobs.length - 1; i >= 0; i--) {
      const job = s.jobs[i]
      if (now >= job.until) {
        s.jobs.splice(i, 1)
        s.comfort = Math.max(0, s.comfort - (job.kind === 7 ? 6 : 1.5))
        s.chain = 0
        sync()
      } else if (solo() && now - job.started > 16 && !s.a[0].walk && s.support === 'standby') serve(job)
      else if (job.kind === 6 && now > nextCat) {
        const seat = (job.seat + 21) % 168
        if (!s.jobs.some((j) => j.seat === seat)) job.seat = seat
        nextCat = now + 5
        sync()
      }
    }
    if (enabled && progress >= stormAt && !s.squall && progress < 0.87) {
      stormAt += s.length > 60000 ? 0.18 : 0.39
      beltStart = now
      s.squall = 23
      s.belts = 0
      log('Turbulence ahead · buckle all three sections')
    }
    if (s.squall > 0) {
      s.squall = Math.max(0, 23 - (now - beltStart))
      if (s.support === 'safety' && now >= s.readyAt && s.belts !== 7) {
        s.sign = true
        secure([0, 1, 2].find((i) => !(s.belts & (1 << i)))!)
        s.delegated++
        s.readyAt = now + 3
      } else if (solo() && !s.a[0].walk && s.support === 'standby' && now - beltStart > 4)
        secure(Math.min(2, Math.floor((now - beltStart - 4) / 4)))
      s.bump = s.squall < 7 ? Math.sin(s.squall * 3.2) * Math.sin(s.squall * 6.3) : 0
      if (!s.squall) {
        const miss = [1, 2, 4].filter((n) => !(s.belts & n)).length
        s.comfort = clamp(s.comfort + (miss ? -3 * miss : 4), 0, 100)
        log(miss ? 'Bumpy ride · check the seat belts' : 'All buckled · smooth service')
      }
    }
    if (enabled && !medical && progress > 0.46 && s.jobs.length < 5) {
      medical = true
      add(7, s.jobs.some((j) => j.seat === 66) ? 70 : 66)
      log('Medical call · first aid at the wing exits')
    }
  }
  function finish(points: number) {
    const smooth = s.touch < 2.4
    s.medal = points >= 880 && smooth ? 'Gold' : points >= 740 ? 'Silver' : 'Bronze'
    s.report =
      s.comfort < 60
        ? '“My coffee arrived before my cup.”'
        : smooth
          ? '“Did we land? My soup didn’t notice.”'
          : '“Great flight. My cat wants the window next time.”'
    const hero = s.a.reduce((a, b) => (b.helped + 2 * b.fixes > a.helped + 2 * a.fixes ? b : a))
    const title = hero.fixes > hero.helped ? 'Chief troubleshooter' : hero.helped ? 'Cabin hero' : 'Ace pilot'
    s.award = title + ' · ' + (r.ctx.players().find((p) => p.id === hero.id)?.name || 'Crew')
    if (s.school) return
    desk.pay()
    s.career.landings++
    s.career.best = Math.max(s.career.best, points)
    desk.save()
  }
  return { repair, tick, finish, cabinStep: service.step }
}
